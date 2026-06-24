import { NextRequest } from "next/server";
import { getAuditRecord, getLatestForSample } from "@/lib/audit/store";
import { getCriteria, getDefaultCriteria } from "@/lib/criteria/store";
import { getBlissAdapter } from "@/lib/bliss";
import { requireRole } from "@/lib/auth/session";
import { buildReportPdf } from "@/lib/report/pdf";
import { errorResponse } from "@/lib/http";

export async function GET(req: NextRequest) {
  try {
    const session = requireRole(["chemist", "admin"]);
    const auditId = req.nextUrl.searchParams.get("auditId");
    const sampleId = req.nextUrl.searchParams.get("sampleId");

    const record = auditId
      ? await getAuditRecord(auditId)
      : sampleId
      ? await getLatestForSample(sampleId)
      : null;

    if (!record) {
      return errorResponse(Object.assign(new Error("No validation record found."), { status: 404 }));
    }

    const bliss = getBlissAdapter();
    const sample = await bliss.getSample(record.sampleId);
    if (!sample) {
      return errorResponse(Object.assign(new Error("Sample no longer in BLISS."), { status: 404 }));
    }
    const criteria =
      (await getCriteria(record.criteriaId)) ?? (await getDefaultCriteria());

    const pdf = await buildReportPdf({
      sample,
      criteria,
      result: record.result,
      generatedBy: session.displayName,
      blissSource: record.blissSource,
    });

    return new Response(pdf as BodyInit, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="validation-${record.sampleId}.pdf"`,
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}

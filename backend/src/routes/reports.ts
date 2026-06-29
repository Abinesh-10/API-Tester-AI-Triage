import { Router } from "express";
import { generateReport } from "../report/pdf";

export const reportsRouter = Router();

reportsRouter.get("/:id/report.pdf", async (req, res) => {
  try {
    const pdf = await generateReport(req.params.id);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="vapt-report-${req.params.id}.pdf"`
    );
    res.send(Buffer.from(pdf));
  } catch (err) {
    const message = err instanceof Error ? err.message : "report failed";
    res.status(message === "scan not found" ? 404 : 500).json({ error: message });
  }
});

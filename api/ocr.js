// /api/ocr.js — Vercel serverless function (Node.js runtime)
//
// This is the "Node.js API — Upload & Validate Image" + "Free OCR API"
// steps of the workflow. The browser never talks to OCR.Space directly
// (that would expose the API key); it always goes through this endpoint.
//
// Request body (JSON):  { imageBase64: "<base64 without data: prefix>", mimeType: "image/png" }
// Response (JSON):      { text: "<raw OCR text>" }  on success
//                        { error: "<message>" }     on failure
//
// Setup:
//   1. Get a free key at https://ocr.space/ocrapi (25,000 requests/month free).
//   2. In the Vercel project → Settings → Environment Variables, add:
//        OCR_SPACE_API_KEY = <your key>
//   3. Redeploy. Until you set this, the endpoint falls back to OCR.Space's
//      public demo key ("helloworld"), which is shared and rate-limited —
//      fine for quick testing, not for daily production use.

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed — POST an image instead." });
    return;
  }

  try {
    const { imageBase64, mimeType } = req.body || {};
    if (!imageBase64) {
      res.status(400).json({ error: "imageBase64 is required." });
      return;
    }

    // Basic size guard (OCR.Space free tier caps ~1MB per image).
    const approxBytes = Math.ceil((imageBase64.length * 3) / 4);
    if (approxBytes > 1024 * 1024) {
      res.status(400).json({ error: "Image is larger than 1MB — please upload a smaller screenshot or crop it." });
      return;
    }

    const apiKey = process.env.OCR_SPACE_API_KEY || "helloworld";
    const dataUrl = `data:${mimeType || "image/jpeg"};base64,${imageBase64}`;

    const params = new URLSearchParams();
    params.append("apikey", apiKey);
    params.append("base64Image", dataUrl);
    params.append("OCREngine", "2");       // engine 2 reads numbers/decimals far more reliably than engine 1
    params.append("isTable", "true");      // preserves column structure instead of losing it
    params.append("scale", "true");        // upscales small screenshots before reading
    params.append("detectOrientation", "true");

    const ocrRes = await fetch("https://api.ocr.space/parse/image", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString()
    });

    if (!ocrRes.ok) {
      res.status(502).json({ error: `OCR.Space request failed (HTTP ${ocrRes.status}).` });
      return;
    }

    const ocrData = await ocrRes.json();

    if (ocrData.IsErroredOnProcessing) {
      const msg = Array.isArray(ocrData.ErrorMessage) ? ocrData.ErrorMessage.join(" ") : (ocrData.ErrorMessage || "OCR processing failed.");
      res.status(502).json({ error: msg });
      return;
    }

    const text = (ocrData.ParsedResults || [])
      .map(r => r.ParsedText || "")
      .join("\n")
      .trim();

    res.status(200).json({ text });
  } catch (err) {
    res.status(500).json({ error: err.message || "OCR request failed." });
  }
};

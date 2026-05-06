const express = require("express");
const multer = require("multer");

const app = express();
const port = process.env.PORT ? Number(process.env.PORT) : 5000;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024,
  },
});

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.post("/api/upload", upload.single("file"), async (req, res) => {
  const file = req.file;
  if (!file) {
    return res
      .status(400)
      .json({ message: 'No file uploaded (field name must be "file")' });
  }

  return res.json({
    message: "Upload received",
    originalName: file.originalname,
    mimeType: file.mimetype,
    size: file.size,
  });
});

const server = app.listen(port, () => {
  console.log(`Upload API listening on http://localhost:${port}`);
});

server.on("error", (err) => {
  console.error(err);
  process.exitCode = 1;
});

setInterval(() => {}, 60_000);

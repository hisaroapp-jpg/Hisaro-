import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "10mb" }));

  // API route for financial insights
  app.post("/api/financial-insights", async (req, res) => {
    try {
      const { transactions, budget } = req.body;
      
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({ 
          error: "GEMINI_API_KEY is not configured on the server. Please add your Gemini API Key in Settings > Secrets." 
        });
      }

      const ai = new GoogleGenAI({
        apiKey: apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });

      // Construct a concise and smart prompt
      const prompt = `You are a professional personal financial advisor. Analyze the following user transaction data and budget information.
Provide a concise, highly actionable "Financial Insight" report with:
1. A brief 1-2 sentence summary of their current spending health.
2. 3-4 highly personalized, concrete saving tips or optimization suggestions based on their category patterns, recurring items, or budget limits.
3. An encouraging closing line.

Format your response in beautifully rendered Markdown with clear sections, bullet points, and appropriate emojis. Keep it concise, engaging, and clear. Do not refer to database IDs or technical terms.

---
Budget Settings:
${budget ? JSON.stringify(budget) : "None set"}

Transaction Records:
${transactions && transactions.length > 0 ? JSON.stringify(transactions.slice(0, 100)) : "No transactions logged yet."}
---`;

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: {
              summary: { type: "STRING" },
              tips: {
                type: "ARRAY",
                items: { type: "STRING" }
              },
              closing: { type: "STRING" }
            },
            required: ["summary", "tips", "closing"]
          }
        }
      });

      const text = response.text;
      let parsedInsights = null;
      try {
        parsedInsights = JSON.parse(text || "{}");
      } catch (parseErr) {
        console.error("Failed to parse Gemini response text:", text, parseErr);
        parsedInsights = {
          summary: text || "We analyzed your transactions but encountered a format issue.",
          tips: ["Try refreshing to generate new insights."],
          closing: "We're here to help you save."
        };
      }
      res.json(parsedInsights);
    } catch (err: any) {
      console.error("Error generating financial insights:", err);
      res.status(500).json({ error: err.message || "An unexpected error occurred." });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();

const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const fs = require("fs");
const path = require("path");
const util = require("util");
const { GoogleGenerativeAI } = require("@google/generative-ai");

dotenv.config({ path: path.join(__dirname, ".env") });

const app = express();
const PORT = process.env.PORT || 5000;
const apiKey = process.env.GEMINI_API_KEY || "";
const keyLoaded = Boolean(apiKey);

const schemes = JSON.parse(
  fs.readFileSync(path.join(__dirname, "data", "schemes.json"), "utf8")
);

app.use(cors());
app.use(express.json());

let model = null;
if (keyLoaded) {
  const genAI = new GoogleGenerativeAI(apiKey);
  model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
}

function normalize(value) {
  return String(value ?? "").trim().toLowerCase();
}

function heuristicRank(userDetails) {
  const age = Number(userDetails.age);
  const gender = normalize(userDetails.gender);
  const occupation = normalize(userDetails.occupation);
  const incomeRange = normalize(userDetails.incomeRange);
  const category = normalize(userDetails.category);

  const ranked = schemes
    .map((scheme) => {
      let score = 0;
      const eligibility = scheme.eligibility || {};
      const schemeCategory = normalize(scheme.category);

      if (schemeCategory && category && schemeCategory.includes(category)) {
        score += 0.2;
      }

      if (eligibility.gender && gender && normalize(eligibility.gender) === gender) {
        score += 0.25;
      }

      if (typeof age === "number" && !Number.isNaN(age)) {
        if (eligibility.ageMin !== undefined && age < eligibility.ageMin) {
          score += 0;
        } else if (eligibility.ageMax !== undefined && age > eligibility.ageMax) {
          score += 0;
        } else {
          score += 0.2;
        }
      }

      if (eligibility.occupation) {
        const occupations = Array.isArray(eligibility.occupation)
          ? eligibility.occupation
          : [eligibility.occupation];
        if (occupations.some((item) => normalize(item).includes(occupation))) {
          score += 0.25;
        }
      }

      if (eligibility.incomeRange) {
        const incomeText = normalize(eligibility.incomeRange);
        if (incomeText.includes("low") || incomeText.includes("bpl") || incomeText.includes("ews") || incomeText.includes("lig")) {
          if (incomeRange.includes("low") || incomeRange.includes("bpl") || incomeRange.includes("ews") || incomeRange.includes("lig")) {
            score += 0.15;
          }
        }
      }

      if (eligibility.category) {
        const categories = Array.isArray(eligibility.category)
          ? eligibility.category
          : [eligibility.category];
        if (categories.some((item) => normalize(item) === category || normalize(item).includes(category))) {
          score += 0.2;
        }
      }

      return {
        schemeId: scheme.id,
        matchConfidence: Number(Math.min(score, 1).toFixed(2)),
        explanation: `Estimated match based on age, occupation, income, and category signals for ${scheme.name}.`,
      };
    })
    .sort((a, b) => b.matchConfidence - a.matchConfidence)
    .slice(0, 8);

  return ranked;
}

function extractJsonArray(text) {
  if (!text) {
    return null;
  }

  const trimmed = text.trim();
  const fenced = trimmed.match(/```json\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    return JSON.parse(fenced[1]);
  }

  const arrayMatch = trimmed.match(/\[[\s\S]*\]/);
  if (arrayMatch) {
    return JSON.parse(arrayMatch[0]);
  }

  return JSON.parse(trimmed);
}

async function rankSchemes(userDetails) {
  if (model) {
    try {
      const prompt = `
You are an eligibility ranking assistant for Indian government schemes.
Rank the schemes by how likely the user is to be eligible.
Return ONLY a JSON array of objects with keys "schemeId", "matchConfidence", and "explanation".
Use values between 0 and 1 for confidence.

User details:
- age: ${userDetails.age ?? "unknown"}
- gender: ${userDetails.gender ?? "unknown"}
- state: ${userDetails.state ?? "unknown"}
- occupation: ${userDetails.occupation ?? "unknown"}
- incomeRange: ${userDetails.incomeRange ?? "unknown"}
- category: ${userDetails.category ?? "unknown"}

Schemes:
${schemes
  .map((scheme) => `- ${scheme.id}: ${scheme.name} | category: ${scheme.category} | eligibility: ${JSON.stringify(scheme.eligibility)}`)
  .join("\n")}

Return only the JSON array.
`;

      const result = await model.generateContent(prompt);
      const responseText = result.response?.text ? result.response.text() : "";
      const parsed = extractJsonArray(responseText);

      if (Array.isArray(parsed)) {
        return parsed.map((item) => ({
          schemeId: item.schemeId,
          matchConfidence: Number(item.matchConfidence),
          explanation: String(item.explanation || ""),
        }));
      }
    } catch (error) {
      console.error("[server] Gemini ranking failed, falling back to heuristic ranking:", util.inspect(error, { depth: null, breakLength: Infinity }));
    }
  }

  return heuristicRank(userDetails);
}

app.post("/api/match", async (req, res) => {
  try {
    const userDetails = {
      age: req.body?.age ?? null,
      gender: req.body?.gender ?? null,
      state: req.body?.state ?? null,
      occupation: req.body?.occupation ?? null,
      incomeRange: req.body?.incomeRange ?? null,
      category: req.body?.category ?? null,
    };

    const rankedSchemes = await rankSchemes(userDetails);
    res.json(rankedSchemes);
  } catch (error) {
    const fullError = util.inspect(error, { depth: null, breakLength: Infinity });
    console.error("[server] Request failed:", fullError);
    res.status(500).json({ error: "Unable to rank schemes at the moment." });
  }
});

app.listen(PORT, () => {
  console.log(`[server] Gemini API key loaded: ${keyLoaded}`);
  console.log(`[server] Running on port ${PORT}`);
});

import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

export interface GeneratedQuestion {
  text: string;
  options: string[];
  correctOptionIndex: number;
  explanation: string;
}

export async function generateMCQs(topic: string, count: number = 5, difficulty: string = 'medium', description: string = ''): Promise<GeneratedQuestion[]> {
  const prompt = `Generate ${count} high-quality medical multiple choice questions strictly and ONLY about the specific topic: "${topic}".
${description ? `Context/Description: ${description}` : ''}
Difficulty level: ${difficulty}.

CRITICAL REQUIREMENTS:
1. Every question MUST be directly and explicitly relevant to the specified topic: "${topic}". DO NOT deviate to related topics unless they are essential for understanding "${topic}".
2. Each question MUST have exactly 4 plausible options.
3. Provide the correct option index (0-3).
4. Provide a detailed explanation for why the correct answer is right and why others are wrong.
5. Ensure medical accuracy and use professional terminology.
6. If the topic is extremely narrow and you cannot generate ${count} unique questions, generate as many as possible (but at least 3).`;

  const response = await ai.models.generateContent({
    model: "gemini-3.1-pro-preview",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            text: { type: Type.STRING, description: "The question text" },
            options: { 
              type: Type.ARRAY, 
              items: { type: Type.STRING },
              description: "Exactly 4 options"
            },
            correctOptionIndex: { type: Type.INTEGER, description: "Index of the correct option (0-3)" },
            explanation: { type: Type.STRING, description: "Brief explanation of the answer" }
          },
          required: ["text", "options", "correctOptionIndex", "explanation"]
        }
      }
    }
  });

  try {
    return JSON.parse(response.text || "[]");
  } catch (error) {
    console.error("Failed to parse Gemini response", error);
    return [];
  }
}


import { GoogleGenAI, Type } from "@google/genai";
import { AnalysisResult } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const ANALYSIS_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    dimensions: {
      type: Type.OBJECT,
      properties: { width: { type: Type.NUMBER }, height: { type: Type.NUMBER } },
      required: ["width", "height"]
    },
    designStrategy: { type: Type.STRING },
    compositionType: { type: Type.STRING },
    visualBalance: { type: Type.STRING },
    typographyGuide: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          role: { type: Type.STRING },
          font: { type: Type.STRING },
          size: { type: Type.STRING }
        }
      }
    },
    colorPalette: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          hex: { type: Type.STRING },
          name: { type: Type.STRING },
          usage: { type: Type.STRING }
        }
      }
    },
    elements: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          type: { type: Type.STRING },
          content: { type: Type.STRING },
          instruction: { type: Type.STRING },
          creativeTip: { type: Type.STRING },
          gridSpan: {
            type: Type.OBJECT,
            properties: {
              startCol: { type: Type.NUMBER },
              endCol: { type: Type.NUMBER },
              startRow: { type: Type.NUMBER },
              endRow: { type: Type.NUMBER }
            },
            required: ["startCol", "endCol", "startRow", "endRow"]
          },
          styles: {
            type: Type.OBJECT,
            properties: {
              color: { type: Type.STRING },
              fontSize: { type: Type.STRING },
              fontWeight: { type: Type.STRING },
              align: { type: Type.STRING },
              opacity: { type: Type.NUMBER },
              borderRadius: { type: Type.STRING },
              shadow: { type: Type.STRING }
            },
            required: ["color", "align"]
          }
        },
        required: ["id", "type", "content", "instruction", "gridSpan", "styles"]
      }
    }
  },
  required: ["title", "elements", "colorPalette", "designStrategy", "compositionType", "visualBalance", "typographyGuide"]
};

export const analyzeDesignImage = async (base64Image: string): Promise<AnalysisResult> => {
  const model = 'gemini-3-pro-preview';
  const base64Data = base64Image.split(',')[1];

  const prompt = `
    你是一名世界级的电商主图还原专家。请对上传的图片进行深度的空间拆解，并生成一份“一比一”物理对齐的 Excel 蓝图。
    
    【核心拆解指令】：
    1. 坐标系：垂直 60 行 (1-60)，水平 36 列 (1-36)。
    2. 物理还原：精准识别每个文字块、产品、价格标签、促销图标。必须确保 startRow/endRow/startCol/endCol 在网格上的位置与原图视觉完全吻合。
    3. 全中文：所有描述、建议、内容必须使用中文。禁止任何英文单词（HEX 色值除外）。
    4. 重点还原：
       - 文字：提取准确的文案。
       - 价格：提取数值和符号。
       - 产品：标记核心产品展示区。
       - 背景/色块：识别大面积的背景色块并标记其坐标。
    5. 修改建议：针对每个元素，给设计师一个实用的改进或替换建议。

    输出：严格符合 JSON Schema。
  `;

  try {
    const response = await ai.models.generateContent({
      model: model,
      contents: [{
        parts: [
          { text: prompt },
          { inlineData: { mimeType: 'image/png', data: base64Data } }
        ]
      }],
      config: {
        responseMimeType: "application/json",
        responseSchema: ANALYSIS_SCHEMA,
      },
    });

    const text = response.text;
    if (!text) throw new Error("AI 响应内容为空");
    return JSON.parse(text) as AnalysisResult;
  } catch (error) {
    console.error("Analysis Error:", error);
    throw error;
  }
};

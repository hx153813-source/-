
export interface DesignElement {
  id: string;
  type: 'text' | 'price' | 'product' | 'promo' | 'background' | 'shape' | 'logo';
  content: string;
  instruction: string;
  gridSpan: {
    startCol: number;
    endCol: number;
    startRow: number;
    endRow: number;
  };
  styles: {
    color: string;
    fontSize: string;
    fontWeight: string;
    align: 'left' | 'center' | 'right';
    opacity: number;
    borderRadius?: string;
    shadow?: string;
  };
  creativeTip?: string; // 专为设计师准备的修改/创作建议
}

export interface AnalysisResult {
  title: string;
  dimensions: { width: number; height: number };
  elements: DesignElement[];
  colorPalette: { hex: string; name: string; usage: string }[];
  designStrategy: string;
  compositionType: string;
  visualBalance: string; // 视觉平衡度分析
  typographyGuide: { role: string; font: string; size: string }[]; // 字体指南
}

export interface AppState {
  image: string | null;
  isAnalyzing: boolean;
  result: AnalysisResult | null;
  error: string | null;
}

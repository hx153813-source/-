
import React, { useState } from 'react';
import { DesignElement } from '../types';
import { Copy, CheckCircle2, Target, AlertCircle } from 'lucide-react';

interface GridBlueprintProps {
  elements: DesignElement[];
}

const GridBlueprint: React.FC<GridBlueprintProps> = ({ elements }) => {
  const COLS = 36;
  const ROWS = 60;
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  
  const getColLabel = (n: number) => {
    let label = '';
    while (n > 0) {
      let m = (n - 1) % 26;
      label = String.fromCharCode(65 + m) + label;
      n = Math.floor((n - m) / 26);
    }
    return label;
  };

  const columns = Array.from({ length: COLS }, (_, i) => getColLabel(i + 1));

  const translateType = (type: string) => {
    switch(type) {
      case 'product': return '产品区';
      case 'price': return '价格区';
      case 'promo': return '利益点';
      case 'logo': return '品牌区';
      case 'shape': return '装饰区';
      case 'background': return '背景色块';
      default: return '文案区';
    }
  };

  return (
    <div className="w-full h-full flex flex-col bg-slate-950 overflow-hidden select-none">
      {/* 蓝图坐标标尺 - 顶部 */}
      <div className="flex bg-[#0f172a] border-b border-white/5 h-8 shrink-0">
        <div className="w-8 shrink-0 border-r border-white/10 flex items-center justify-center font-black text-[8px] text-slate-600">
          *
        </div>
        {columns.map(col => (
          <div key={col} className="flex-1 border-r border-white/5 flex items-center justify-center text-[8px] font-black text-slate-600">
            {col}
          </div>
        ))}
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* 蓝图网格主体 */}
        <div 
          className="flex-1 relative" 
          style={{ 
            backgroundImage: `
              linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px),
              linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px)
            `,
            backgroundSize: `${100 / COLS}% ${100 / ROWS}%`
          }}
        >
          {elements.map((el) => {
            const { startCol, endCol, startRow, endRow } = el.gridSpan;
            
            // 计算百分比位置
            const left = ((startCol - 1) / COLS) * 100;
            const top = ((startRow - 1) / ROWS) * 100;
            const width = ((endCol - startCol + 1) / COLS) * 100;
            const height = ((endRow - startRow + 1) / ROWS) * 100;

            const getTypeTheme = () => {
              switch(el.type) {
                case 'product': return 'bg-blue-600/30 border-blue-400/50 text-blue-100';
                case 'price': return 'bg-rose-600/30 border-rose-400/50 text-rose-100';
                case 'promo': return 'bg-amber-600/30 border-amber-400/50 text-amber-100';
                case 'logo': return 'bg-indigo-600/30 border-indigo-400/50 text-indigo-100';
                case 'background': return 'bg-slate-700/20 border-white/10 text-white/20 opacity-50';
                default: return 'bg-slate-600/30 border-slate-400/50 text-slate-100';
              }
            };

            const isHovered = hoveredId === el.id;

            return (
              <div
                key={el.id}
                onMouseEnter={() => setHoveredId(el.id)}
                onMouseLeave={() => setHoveredId(null)}
                className={`absolute border transition-all duration-300 flex flex-col p-1 overflow-hidden cursor-crosshair ${getTypeTheme()} ${isHovered ? 'z-50 ring-2 ring-white/30 scale-[1.005] opacity-100' : 'opacity-80'}`}
                style={{
                  left: `${left}%`,
                  top: `${top}%`,
                  width: `${width}%`,
                  height: `${height}%`,
                }}
              >
                {/* 迷你标签 */}
                <div className="flex items-center justify-between mb-0.5 pointer-events-none">
                  <span className="text-[6px] font-black px-1 py-0 bg-black/40 rounded border border-white/5 uppercase tracking-tighter">
                    {translateType(el.type)}
                  </span>
                  <span className="text-[6px] font-mono opacity-30">
                    {getColLabel(startCol)}{startRow}
                  </span>
                </div>
                
                {/* 预览文案 */}
                <div className="flex-1 flex flex-col justify-center overflow-hidden pointer-events-none">
                  <span className="font-bold text-[8px] sm:text-[9px] truncate leading-tight">{el.content}</span>
                </div>

                {/* 悬浮细节弹窗 */}
                {isHovered && el.type !== 'background' && (
                  <div className="absolute inset-0 bg-slate-900/95 p-3 flex flex-col gap-2 overflow-y-auto animate-in fade-in duration-200">
                    <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                      <span className="text-[9px] font-black text-indigo-400 flex items-center gap-2">
                         <Target size={10} /> 物理坐标还原
                      </span>
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          navigator.clipboard.writeText(el.content);
                          setCopiedId(el.id);
                          setTimeout(() => setCopiedId(null), 2000);
                        }}
                        className="p-1 rounded-md bg-white/5 hover:bg-white/20 transition-all"
                      >
                        {copiedId === el.id ? <CheckCircle2 size={12} className="text-emerald-500" /> : <Copy size={12} className="text-white/60" />}
                      </button>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <div className="text-[9px] font-bold text-slate-100 leading-relaxed border-l-2 border-indigo-500 pl-2">
                        “{el.creativeTip || '按位还原'}”
                      </div>
                      <div className="flex items-center gap-4 text-[8px] font-black text-slate-500 uppercase">
                         <div className="flex flex-col">起点 <span className="text-white">{getColLabel(startCol)}{startRow}</span></div>
                         <div className="flex flex-col">格数 <span className="text-white">{endCol-startCol+1}x{endRow-startRow+1}</span></div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default GridBlueprint;

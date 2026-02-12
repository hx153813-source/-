
import React, { useState, useCallback } from 'react';
import { 
  Monitor, Layout, Download, Trash2, Zap, Palette, Info, 
  FileSpreadsheet, Sparkles, AlertCircle, Maximize2, Move,
  Settings, History, ChevronRight, Eye, EyeOff, Sliders,
  Loader2, Image as ImageIcon, Target
} from 'lucide-react';
import { analyzeDesignImage } from './services/geminiService';
import { AppState, DesignElement } from './types';
import GridBlueprint from './components/GridBlueprint';
import ExcelJS from 'exceljs';
import fileSaver from 'file-saver';

const { saveAs } = fileSaver;

const App: React.FC = () => {
  const [state, setState] = useState<AppState>({
    image: null,
    isAnalyzing: false,
    result: null,
    error: null,
  });
  const [opacity, setOpacity] = useState(0.3); // 对照透明度
  const [isExporting, setIsExporting] = useState(false);
  const [showOverlay, setShowOverlay] = useState(false);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }, []);

  const handleFile = (file: File) => {
    if (file.size > 12 * 1024 * 1024) {
      setState(prev => ({ ...prev, error: "文件过大，请控制在 12MB 以内。" }));
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const base64 = e.target?.result as string;
      setState({ image: base64, isAnalyzing: false, result: null, error: null });
    };
    reader.readAsDataURL(file);
  };

  const startAnalysis = async () => {
    if (!state.image) return;
    setState(prev => ({ ...prev, isAnalyzing: true, error: null }));
    try {
      const result = await analyzeDesignImage(state.image);
      setState(prev => ({ ...prev, result, isAnalyzing: false }));
    } catch (err) {
      setState(prev => ({ ...prev, error: "解析失败，请检查网络或图片质量。", isAnalyzing: false }));
    }
  };

  const exportToExcel = async () => {
    if (!state.result || !state.image) return;
    setIsExporting(true);
    try {
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('蓝图对照表');

      // 1. 设置规格
      sheet.views = [{ state: 'frozen', xSplit: 2, ySplit: 0 }]; 
      for (let i = 1; i <= 65; i++) sheet.getRow(i).height = 14;
      sheet.getColumn(1).width = 45; 
      sheet.getColumn(2).width = 3; 
      for (let i = 3; i <= 38; i++) sheet.getColumn(i).width = 4;

      // 2. 嵌入原图
      const imageId = workbook.addImage({ base64: state.image.split(',')[1], extension: 'png' });
      sheet.addImage(imageId, { tl: { col: 0, row: 0 } as any, br: { col: 1, row: 60 } as any });

      // 3. 碰撞检测与优先级排序
      // 优先级定义：数值越小优先级越高
      const priorityMap: Record<string, number> = {
        'price': 1,
        'promo': 2,
        'logo': 3,
        'text': 4,
        'product': 5,
        'shape': 6,
        'background': 7
      };

      const sortedElements = [...state.result.elements].sort((a, b) => {
        return (priorityMap[a.type] || 99) - (priorityMap[b.type] || 99);
      });

      // 追踪已占用的单元格 (row-col string set)
      const occupiedCells = new Set<string>();

      // 4. 填充蓝图
      sortedElements.forEach((el) => {
        const { startCol, endCol, startRow, endRow } = el.gridSpan;
        
        // 检查范围是否已被占用
        let isOverlap = false;
        for (let r = startRow; r <= endRow; r++) {
          for (let c = startCol; c <= endCol; c++) {
            if (occupiedCells.has(`${r}-${c}`)) {
              isOverlap = true;
              break;
            }
          }
          if (isOverlap) break;
        }

        // 如果重叠且不是背景，尝试缩小范围或跳过（背景重叠直接跳过以防混乱）
        if (isOverlap) return;

        // 标记占用
        for (let r = startRow; r <= endRow; r++) {
          for (let c = startCol; c <= endCol; c++) {
            occupiedCells.add(`${r}-${c}`);
          }
        }

        const exStartCol = startCol + 2; 
        const exEndCol = endCol + 2;
        
        try {
          sheet.mergeCells(startRow, exStartCol, endRow, exEndCol);
          const cell = sheet.getCell(startRow, exStartCol);
          cell.value = el.content;
          
          let bgColor = 'FFF1F5F9';
          let textColor = 'FF334155';
          let borderColor = 'FFCBD5E1';
          
          if (el.type === 'price') { bgColor = 'FFFEE2E2'; textColor = 'FFB91C1C'; borderColor = 'FFF87171'; }
          else if (el.type === 'promo') { bgColor = 'FFFEF3C7'; textColor = 'FF92400E'; borderColor = 'FFFBBF24'; }
          else if (el.type === 'product') { bgColor = 'FFDBEAFE'; textColor = 'FF1E40AF'; borderColor = 'FF60A5FA'; }
          else if (el.type === 'logo') { bgColor = 'FFE0E7FF'; textColor = 'FF3730A3'; borderColor = 'FF818CF8'; }

          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
          cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
          cell.font = { bold: true, size: 9, color: { argb: textColor } };
          cell.border = {
            top: { style: 'medium', color: { argb: borderColor } },
            left: { style: 'medium', color: { argb: borderColor } },
            bottom: { style: 'medium', color: { argb: borderColor } },
            right: { style: 'medium', color: { argb: borderColor } }
          };

          if (el.creativeTip) {
            cell.note = {
              texts: [
                { font: { bold: true, size: 9 }, text: '【建议】\n' },
                { font: { size: 9 }, text: el.creativeTip }
              ]
            };
          }
        } catch(e) {
          console.warn('Excel merge failed for element:', el.id, e);
        }
      });

      const buffer = await workbook.xlsx.writeBuffer();
      saveAs(new Blob([buffer]), `物理还原蓝图_精简版_${Date.now()}.xlsx`);
    } catch (err) {
      setState(prev => ({ ...prev, error: "导出失败。" }));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="h-screen flex flex-col bg-[#0f172a] overflow-hidden" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
      <nav className="h-12 bg-[#1e293b] border-b border-slate-700/50 flex items-center justify-between px-4 shrink-0">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <div className="bg-indigo-500 p-1 rounded-lg"><Monitor size={16} /></div>
            <span className="text-sm font-black tracking-tighter text-white">蓝图大师 Pro</span>
          </div>
          <div className="hidden md:flex items-center gap-4 text-xs text-slate-400 font-bold uppercase tracking-wider">
            <span className="hover:text-white cursor-pointer transition">文件</span>
            <span className="hover:text-white cursor-pointer transition">编辑</span>
            <span className="hover:text-white cursor-pointer transition">视图</span>
            <span className="hover:text-white cursor-pointer transition">帮助</span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {state.result && (
            <button 
              onClick={exportToExcel}
              disabled={isExporting}
              className="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2 transition-all shadow-lg active:scale-95 disabled:opacity-50"
            >
              {isExporting ? <Loader2 size={14} className="animate-spin" /> : <FileSpreadsheet size={14} />}
              导出整洁版 Excel
            </button>
          )}
          <div className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-400">
             <Settings size={14} />
          </div>
        </div>
      </nav>

      <div className="flex-1 flex overflow-hidden">
        <aside className="w-16 bg-[#1e293b]/50 border-r border-slate-800 flex flex-col items-center py-6 gap-8 shrink-0">
          <div className="p-3 text-indigo-400 bg-indigo-500/10 rounded-2xl cursor-pointer"><Layout size={24} /></div>
          <div className="p-3 text-slate-500 hover:text-white transition cursor-pointer"><History size={24} /></div>
          <div className="p-3 text-slate-500 hover:text-white transition cursor-pointer"><Zap size={24} /></div>
          <div className="mt-auto p-3 text-slate-500 hover:text-white transition cursor-pointer"><Info size={24} /></div>
        </aside>

        <div className="flex-1 flex flex-col overflow-hidden">
          {!state.image ? (
            <div className="flex-1 flex flex-col items-center justify-center p-12 text-center" onClick={() => document.getElementById('fileInput')?.click()}>
              <div className="w-64 h-64 border-2 border-dashed border-slate-700 rounded-[3rem] flex items-center justify-center text-slate-700 hover:border-indigo-500 hover:text-indigo-500 transition-all cursor-pointer group">
                <ImageIcon size={64} className="group-hover:scale-110 transition-transform" />
              </div>
              <h2 className="mt-8 text-2xl font-black text-slate-300">拖入主图开启工程还原</h2>
              <p className="mt-2 text-slate-500 font-medium">支持像素坐标智能识别，一键复刻设计布局</p>
              <input id="fileInput" type="file" className="hidden" accept="image/*" onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])} />
            </div>
          ) : (
            <div className="flex-1 flex flex-col overflow-hidden">
              <div className="h-14 bg-[#0f172a] border-b border-slate-800 flex items-center justify-between px-6 shrink-0">
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-800 rounded-lg text-xs font-bold text-slate-400 border border-slate-700">
                    <Sliders size={14} /> 蓝图模式: 60×36 物理对照
                  </div>
                  {state.result && (
                    <div className="flex items-center gap-3 ml-4">
                      <span className="text-[10px] font-black text-slate-500 uppercase">对照强度</span>
                      <input 
                        type="range" min="0" max="1" step="0.01" 
                        value={opacity} 
                        onChange={(e) => setOpacity(parseFloat(e.target.value))}
                        className="w-32 accent-indigo-500 h-1 bg-slate-800 rounded-lg"
                      />
                      <button 
                        onClick={() => setShowOverlay(!showOverlay)}
                        className={`p-2 rounded-lg transition ${showOverlay ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'}`}
                        title="叠加模式"
                      >
                        {showOverlay ? <Eye size={16} /> : <EyeOff size={16} />}
                      </button>
                    </div>
                  )}
                </div>
                {!state.result && !state.isAnalyzing && (
                  <button 
                    onClick={startAnalysis}
                    className="bg-indigo-600 hover:bg-indigo-500 text-white px-6 py-2 rounded-xl font-black text-sm flex items-center gap-2 shadow-xl shadow-indigo-500/10 active:scale-95 transition-all"
                  >
                    <Zap size={16} fill="currentColor" /> 开始分析解析
                  </button>
                )}
                {state.isAnalyzing && (
                  <div className="flex items-center gap-3 text-indigo-400">
                    <Loader2 size={16} className="animate-spin" />
                    <span className="text-xs font-black uppercase tracking-widest">扫描物理层级...</span>
                  </div>
                )}
              </div>

              <div className="flex-1 flex overflow-hidden p-6 gap-6">
                <div className="flex-1 flex flex-col gap-4 overflow-hidden">
                  <div className="flex items-center justify-between text-[10px] font-black text-slate-500 uppercase tracking-widest px-2">
                    <span className="flex items-center gap-2 text-slate-300"><Target size={12} className="text-indigo-500" /> 原始参考 (RAW REFERENCE)</span>
                  </div>
                  <div className="flex-1 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden relative group">
                    <img src={state.image} className="w-full h-full object-contain" alt="Reference" />
                    <div className="absolute left-0 top-0 bottom-0 w-8 bg-black/60 backdrop-blur-sm flex flex-col text-[6px] font-mono text-white/30 border-r border-white/5 pointer-events-none">
                      {Array.from({ length: 60 }).map((_, i) => (
                        <div key={i} className="flex-1 border-b border-white/5 flex items-center justify-center">{(i+1).toString().padStart(2,'0')}</div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex-1 flex flex-col gap-4 overflow-hidden relative">
                  <div className="flex items-center justify-between text-[10px] font-black text-slate-500 uppercase tracking-widest px-2">
                    <span className="flex items-center gap-2 text-slate-300"><FileSpreadsheet size={12} className="text-emerald-500" /> 物理结构 (PHYSICAL BLUEPRINT)</span>
                  </div>
                  <div className="flex-1 relative bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
                    {!state.result ? (
                      <div className="w-full h-full flex flex-col items-center justify-center text-slate-700 opacity-20">
                        <Zap size={64} fill="currentColor" />
                        <p className="mt-4 font-black">等待指令</p>
                      </div>
                    ) : (
                      <>
                        <GridBlueprint elements={state.result.elements} />
                        {showOverlay && (
                          <div className="absolute inset-0 pointer-events-none z-10" style={{ opacity }}>
                            <img src={state.image} className="w-full h-full object-contain" alt="Overlay" />
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {state.result && (
          <aside className="w-80 bg-[#1e293b] border-l border-slate-800 flex flex-col overflow-hidden shrink-0">
            <div className="h-14 border-b border-slate-800 flex items-center px-6 gap-3 shrink-0">
               <Palette size={16} className="text-indigo-500" />
               <h4 className="text-xs font-black uppercase tracking-wider text-white">设计资产与参数</h4>
            </div>
            <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-8">
              <section>
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-4">构图建议</label>
                <div className="p-4 bg-slate-900/50 rounded-xl border border-slate-800 text-sm leading-relaxed text-slate-300">
                  {state.result.designStrategy}
                </div>
              </section>

              <section>
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-4">核心色彩集</label>
                <div className="grid grid-cols-1 gap-3">
                  {state.result.colorPalette.map((c, i) => (
                    <div key={i} className="flex items-center justify-between p-3 bg-slate-900/50 rounded-xl border border-slate-800 group hover:border-slate-600 transition">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg shadow-inner border border-white/10" style={{ backgroundColor: c.hex }} />
                        <span className="text-xs font-bold text-slate-300">{c.usage}</span>
                      </div>
                      <span className="text-[10px] font-mono font-bold text-slate-500 group-hover:text-indigo-400">{c.hex}</span>
                    </div>
                  ))}
                </div>
              </section>

              <section>
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-4">排版层级建议</label>
                <div className="space-y-3">
                  {state.result.typographyGuide.map((t, i) => (
                    <div key={i} className="p-4 bg-slate-800/50 rounded-xl border border-slate-800 flex flex-col gap-2">
                       <span className="text-[10px] font-bold text-indigo-400">{t.role}</span>
                       <div className="flex items-center justify-between">
                         <span className="text-xs font-black text-slate-200">{t.font}</span>
                         <span className="text-[10px] font-mono text-slate-500">{t.size}px</span>
                       </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </aside>
        )}
      </div>

      <footer className="h-6 bg-indigo-600 flex items-center justify-between px-4 text-[9px] font-black uppercase tracking-widest shrink-0 text-white">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1"><Sparkles size={8} /> 引擎状态: 极速模式</span>
          <span className="flex items-center gap-1 opacity-60">分辨率: {state.result?.dimensions.width}×{state.result?.dimensions.height}</span>
        </div>
        <div>PIXEL BLUEPRINT PRO v3.5.0</div>
      </footer>
    </div>
  );
};

export default App;

import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

export const CascadeNode = ({ node }) => {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <div className="flex flex-col items-center animate-in fade-in duration-300">
      <div className="relative p-3 rounded-lg border-2 border-slate-200 bg-white w-48 shadow-md mb-4 z-10 hover:shadow-xl transition-all">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-xs text-center flex-1 truncate uppercase text-slate-600">{node.name}</span>
          {node.children?.length > 0 && (
            <button onClick={() => setCollapsed(!collapsed)} className="text-slate-400 hover:text-slate-600">
              {collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
            </button>
          )}
        </div>
        <div className="text-center mt-1">
          <span className="text-lg font-black text-slate-800">{node.value.toLocaleString()}</span>
          <span className="text-[10px] text-slate-500 ml-1">m</span>
        </div>
      </div>
      {!collapsed && node.children?.length > 0 && (
        <>
          <div className="w-px h-4 bg-slate-300 -mt-4 mb-0"></div>
          <div className="flex items-start gap-4 border-t border-slate-300 pt-4 px-2">
            {node.children.map((child, i) => <CascadeNode key={i} node={child} />)}
          </div>
        </>
      )}
    </div>
  );
};

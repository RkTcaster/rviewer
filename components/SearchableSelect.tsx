"use client";
import { useState, useRef, useEffect } from "react";
import { Search, ChevronDown, X } from "lucide-react";

interface Props {
  options: string[];
  selected: string;
  onChange: (value: string) => void;
  onClose?: () => void;
  placeholder: string;
  label: string;
  // Opcional: nombre de opción → ruta del logo, mostrado a la izquierda del texto
  logos?: Record<string, string>;
  // Opcional: nombre de opción → texto extra que también matchea la búsqueda (ej. nombre del equipo)
  searchText?: Record<string, string>;
}

export function SearchableSelect({ options, selected, onChange, onClose, placeholder, label, logos, searchText }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  const q = search.toLowerCase();
  const filtered = options.filter(opt =>
    opt.toLowerCase().includes(q) || searchText?.[opt]?.toLowerCase().includes(q)
  );

  // Cerrar el dropdown es la señal de "terminé de elegir": aplica sin esperar el debounce.
  const close = () => { setIsOpen(false); onClose?.(); };

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        onClose?.();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen, onClose]);

  return (
    <div className="flex flex-col gap-1 relative" ref={containerRef}>
      <label className="text-[11px] font-bold text-gray-200 uppercase tracking-wider">{label}</label>
      <div 
        onClick={() => { if (isOpen) close(); else setIsOpen(true); }}
        className="flex items-center justify-between border border-gray-700 p-2 rounded bg-[#252a33] text-gray-200 min-w-[140px] text-sm outline-none focus:ring-1 focus:ring-blue-600">
        <span className={`flex items-center gap-2 ${selected ? "text-gray-200 font-medium" : "text-gray-400"}`}>
          {selected && logos?.[selected] && <img src={logos[selected]} alt="" className="w-5 h-5 object-contain shrink-0" />}
          {selected || placeholder}
        </span>
        <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </div>

      {isOpen && (
        <div className="absolute top-[100%] left-0 w-full mt-1 bg-[#1e2128] border border-gray-700 rounded-md shadow-lg z-50 overflow-hidden animate-in fade-in zoom-in duration-150">
          <div className="flex items-center border-b border-gray-700 px-2 py-1 bg-[#1a1d23]">
            <Search className="w-3.5 h-3.5 text-gray-400" />
            <input
              autoFocus
              className="w-full p-2 text-sm bg-transparent outline-none text-gray-200"
              placeholder="Search..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClick={(e) => e.stopPropagation()}
            />
          </div>
          <div className="max-h-[200px] overflow-y-auto">
            <div
              onClick={() => { onChange(''); setSearch(""); close(); }}
              className={`p-2 text-sm cursor-pointer hover:bg-blue-900 transition-colors text-gray-400 ${!selected ? 'bg-blue-900 font-bold text-gray-200' : ''}`}
            >
              All
            </div>
            {filtered.length > 0 ? (
              filtered.map(opt => (
                <div
                  key={opt}
                  onClick={() => { onChange(opt); setSearch(""); close(); }}
                  className={`p-2 text-sm cursor-pointer hover:bg-blue-900 transition-colors flex items-center gap-2 ${selected === opt ? 'bg-blue-900 font-bold' : ''}`}
                >
                  {logos?.[opt] && <img src={logos[opt]} alt="" className="w-5 h-5 object-contain shrink-0" />}
                  {opt}
                </div>
              ))
            ) : (
              <div className="p-3 text-xs text-gray-400 text-center">No hay resultados</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
import {
  BookMarked,
  Clock,
  FileCode2,
  FileText,
  Headphones,
  Heart,
  Library,
} from "lucide-react";
import type { LibraryFilter } from "../library/BookshelfView";

interface SidebarProps {
  activeFilter: LibraryFilter;
  bookCounts: {
    all: number;
    recent: number;
    favorites: number;
    epub: number;
    pdf: number;
    md: number;
    txt: number;
  };
  onSelectFilter: (filter: LibraryFilter) => void;
  onOpenMusicDrawer: () => void;
}

export function Sidebar({
  activeFilter,
  bookCounts,
  onSelectFilter,
  onOpenMusicDrawer,
}: SidebarProps) {
  const navItems: {
    id: LibraryFilter;
    label: string;
    icon: typeof Library;
    count: number;
  }[] = [
    { id: "all", label: "全部书籍", icon: Library, count: bookCounts.all },
    { id: "recent", label: "最近阅读", icon: Clock, count: bookCounts.recent },
    { id: "favorites", label: "我的收藏", icon: Heart, count: bookCounts.favorites },
  ];

  const formatItems: {
    id: LibraryFilter;
    label: string;
    icon: typeof FileText;
    count: number;
  }[] = [
    { id: "epub", label: "EPUB 电子书", icon: BookMarked, count: bookCounts.epub },
    { id: "pdf", label: "PDF 文档", icon: FileText, count: bookCounts.pdf },
    { id: "md", label: "Markdown 笔记", icon: FileCode2, count: bookCounts.md },
    { id: "txt", label: "TXT 小说", icon: FileText, count: bookCounts.txt },
  ];

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden h-full w-60 shrink-0 flex-col border-r border-[#E6DEC9] bg-[#F4EFE5] pb-20 md:flex">
        {/* Brand */}
        <div className="flex items-center gap-2.5 px-5 py-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#2B241D] to-[#C26D3A] text-white shadow-sm">
            <span className="font-serif text-base font-bold">墨</span>
          </div>
          <div>
            <p className="font-serif text-base font-bold leading-none text-[#231D17]">
              InkTune 墨韵
            </p>
            <p className="mt-1 whitespace-nowrap text-[10px] tracking-wider text-[#84796D]">
              READ & LISTEN
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-2">
          <div>
            <p className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-widest text-[#94887A]">
              书库导航
            </p>
            <ul className="space-y-0.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeFilter === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onSelectFilter(item.id)}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition ${
                        active
                          ? "bg-[#241E18] text-[#FAF7F2] shadow-sm"
                          : "text-[#4D443B] hover:bg-[#EAE1D2]"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4" />
                        {item.label}
                      </span>
                      <span className="text-[11px] opacity-65">{item.count}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          <div>
            <p className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-widest text-[#94887A]">
              按格式筛选
            </p>
            <ul className="space-y-0.5">
              {formatItems.map((item) => {
                const Icon = item.icon;
                const active = activeFilter === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onSelectFilter(item.id)}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition ${
                        active
                          ? "bg-[#C26D3A] text-white shadow-sm"
                          : "text-[#4D443B] hover:bg-[#EAE1D2]"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4" />
                        {item.label}
                      </span>
                      <span className="text-[11px] opacity-65">{item.count}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          <div>
            <p className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-widest text-[#94887A]">
              音乐伴读
            </p>
            <button
              type="button"
              onClick={onOpenMusicDrawer}
              className="flex w-full items-center gap-2.5 rounded-xl border border-[#DFD4C0] bg-[#FFFDF8] px-3 py-2.5 text-left text-xs font-semibold text-[#2B231C] transition hover:border-[#C26D3A]"
            >
              <Headphones className="h-4 w-4 text-[#C26D3A]" />
              <div>
                <p>音乐与氛围音面板</p>
                <p className="text-[10px] font-normal text-[#857A6E]">
                  电脑播放切换 · 本地曲库
                </p>
              </div>
            </button>
          </div>
        </nav>
      </aside>

      {/* Mobile Top Quick Nav (shown below md breakpoint) */}
      <div className="flex items-center justify-between border-b border-[#E6DEC9] bg-[#F4EFE5] px-4 py-2.5 md:hidden">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[#2B241D] to-[#C26D3A] font-serif text-xs font-bold text-white">
            墨
          </div>
          <span className="font-serif text-sm font-bold text-[#231D17]">
            InkTune 墨韵
          </span>
        </div>
        <div className="flex items-center gap-1 text-xs">
          {navItems.map((item) => {
            const active = activeFilter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectFilter(item.id)}
                className={`rounded-lg px-2.5 py-1 font-medium ${
                  active ? "bg-[#241E18] text-white" : "text-[#5C5248]"
                }`}
              >
                {item.label.replace("全部", "").replace("我的", "")}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}

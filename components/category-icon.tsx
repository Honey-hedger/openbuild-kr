import {
  Bot,
  Clapperboard,
  FileText,
  Globe,
  LayoutGrid,
  LineChart,
  NotebookPen,
  Server,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { galleryCategoryOf } from "@/lib/gallery";
import type { GalleryCategory, ProjectCard } from "@/lib/types";

const CATEGORY_ICON: Record<GalleryCategory, LucideIcon> = {
  all: LayoutGrid,
  pdf: FileText,
  media: Clapperboard,
  finance: LineChart,
  automation: Bot,
  agent: Workflow,
  productivity: NotebookPen,
  site: Globe,
  selfhost: Server,
};

const CATEGORY_TONE: Record<GalleryCategory, string> = {
  all: "bg-[rgba(255,255,255,0.08)] text-[#d3d3d4]",
  pdf: "bg-[rgba(87,193,255,0.14)] text-[#57c1ff]",
  media: "bg-[rgba(255,97,97,0.14)] text-[#ff6161]",
  finance: "bg-[rgba(89,212,153,0.14)] text-[#59d499]",
  automation: "bg-[rgba(255,197,51,0.14)] text-[#ffc533]",
  agent: "bg-[rgba(87,193,255,0.14)] text-[#57c1ff]",
  productivity: "bg-[rgba(255,255,255,0.08)] text-[#d3d3d4]",
  site: "bg-[rgba(89,212,153,0.14)] text-[#59d499]",
  selfhost: "bg-[rgba(255,197,51,0.14)] text-[#ffc533]",
};

export function categoryOfCard(card: ProjectCard): GalleryCategory {
  if (card.shelf) return card.shelf;
  if (card.categories && card.categories.length > 0) return galleryCategoryOf(card.categories);
  return "all";
}

export function CategoryIconTile({
  category,
  size = "md",
}: {
  category: GalleryCategory;
  size?: "sm" | "md";
}) {
  const Icon = CATEGORY_ICON[category];
  const box = size === "sm" ? "h-9 w-9" : "h-10 w-10";
  return (
    <span className={`inline-flex ${box} shrink-0 items-center justify-center rounded-lg ${CATEGORY_TONE[category]}`}>
      <Icon className="h-4 w-4" aria-hidden="true" />
    </span>
  );
}

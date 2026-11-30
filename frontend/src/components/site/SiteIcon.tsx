import {
  Building2,
  Code2,
  Cookie,
  Download,
  Folder,
  Globe,
  History,
  Layers,
  Link2,
  Lock,
  Megaphone,
  Monitor,
  Puzzle,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { IconName } from "@/content/site";

const ICONS: Record<IconName, LucideIcon> = {
  layers: Layers,
  globe: Globe,
  users: Users,
  code: Code2,
  puzzle: Puzzle,
  cookie: Cookie,
  shield: ShieldCheck,
  history: History,
  lock: Lock,
  folder: Folder,
  download: Download,
  monitor: Monitor,
  shopping: ShoppingBag,
  megaphone: Megaphone,
  share: Share2,
  link: Link2,
  building: Building2,
};

export default function SiteIcon({ name, size = 20, className }: { name: IconName; size?: number; className?: string }) {
  const Icon = ICONS[name];
  return <Icon size={size} strokeWidth={1.75} className={className} />;
}

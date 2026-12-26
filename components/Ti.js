'use client';
import { Hand, Move, MapPin, Wand2, Pentagon, SquareDashed, Building2, Box, TreeDeciduous, Compass, Ruler, Spline, Trash2, ArrowDownToLine, Cpu, Plug, Zap, MousePointer2, Image as ImageI, House, Boxes, Grid2x2, Sun, RectangleHorizontal, ArrowUpDown, RotateCw, CopyPlus } from 'lucide-react';

/* line icons for the drawing toolbars, instead of the emoji their labels start with */
const IC = { pan: Hand, sys: Move, loc: MapPin, wand: Wand2, roof: Pentagon, zone: SquareDashed, nbr: Building2, bld: Box, tree: TreeDeciduous, edge: Compass, scale: Ruler, move: Spline, del: Trash2,
  drop: ArrowDownToLine, inv: Cpu, load: Plug, eroom: Zap, select: MousePointer2, img: ImageI, objs: Boxes, mods: Grid2x2, sun: Sun, bldg: House,
  rect: RectangleHorizontal, poly: Pentagon, nrect: Building2, push: ArrowUpDown, rotate: RotateCw, delmod: CopyPlus };
export const noEmoji = s => String(s).replace(/^[^\p{L}\p{N}(«"]+/u, '');
export function Ti({ k, l }) { const I = IC[k]; return I ? <><I className="ti" aria-hidden="true" />{noEmoji(l)}</> : l; }

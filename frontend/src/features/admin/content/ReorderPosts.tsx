"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { ArrowDown, ArrowUp, GripVertical, Loader2 } from "lucide-react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { api, errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";

export type OrderItem = { slug: string; title: string; date?: string };

function Row({
  item,
  index,
  count,
  move,
}: {
  item: OrderItem;
  index: number;
  count: number;
  move: (from: number, to: number) => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: item.slug });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "flex items-center gap-3 border-t border-border bg-card px-3 py-2.5 text-sm first:border-t-0",
        isDragging && "relative z-10 rounded-md shadow-lg ring-1 ring-primary/40",
      )}
    >
      <button
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        type="button"
        aria-label={`Drag ${item.title}`}
        className="cursor-grab touch-none rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground active:cursor-grabbing"
      >
        <GripVertical size={16} />
      </button>
      <span className="w-6 text-right font-mono text-xs text-muted-foreground">{index + 1}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-foreground">{item.title}</span>
        <span className="block font-mono text-xs text-muted-foreground">
          /blog/{item.slug}
          {item.date && ` · ${item.date}`}
        </span>
      </span>
      <button type="button" aria-label={`Move ${item.title} up`} disabled={index === 0} onClick={() => move(index, index - 1)} className="btn-ghost h-8 px-2">
        <ArrowUp size={14} />
      </button>
      <button
        type="button"
        aria-label={`Move ${item.title} down`}
        disabled={index === count - 1}
        onClick={() => move(index, index + 1)}
        className="btn-ghost h-8 px-2"
      >
        <ArrowDown size={14} />
      </button>
    </li>
  );
}

/** Drag blog posts (or use the arrows) into the order the website shows them */
export default function ReorderPosts({
  items: initial,
  custom,
  onDone,
}: {
  /** the posts on the website, in their current order */
  items: OrderItem[];
  /** an order was saved before (else they're newest first) */
  custom: boolean;
  onDone: (saved: boolean) => void;
}) {
  const [items, setItems] = useState(initial);
  const [busy, setBusy] = useState(false);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const changed = items.some((it, i) => it.slug !== initial[i]?.slug);

  const move = (from: number, to: number) => setItems((list) => arrayMove(list, from, to));
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    setItems((list) => arrayMove(list, list.findIndex((i) => i.slug === active.id), list.findIndex((i) => i.slug === over.id)));
  };

  const save = async (slugs: string[], message: string) => {
    setBusy(true);
    try {
      await api("/admin/content/order/blog", { method: "PUT", body: { slugs }, noWorkspace: true });
      toast.success(message);
      onDone(true);
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex-1 text-sm text-muted-foreground">
          Drag the posts — or use the arrows — into the order the blog shows them. New posts go on top.
        </p>
        {custom && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void save([], "Back to newest first.")}
            className="btn-ghost text-muted-foreground"
          >
            Reset to newest first
          </button>
        )}
        <button type="button" disabled={busy} onClick={() => onDone(false)} className="btn-secondary">
          Cancel
        </button>
        <button
          type="button"
          disabled={busy || !changed}
          onClick={() => void save(items.map((i) => i.slug), "Order saved. The blog shows it within a minute.")}
          className="btn-primary"
        >
          {busy && <Loader2 size={14} className="animate-spin" />} Save order
        </button>
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={items.map((i) => i.slug)} strategy={verticalListSortingStrategy}>
          <ol className="overflow-hidden rounded-lg border border-border bg-card">
            {items.map((item, i) => (
              <Row key={item.slug} item={item} index={i} count={items.length} move={move} />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
    </div>
  );
}

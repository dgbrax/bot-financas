'use client'

import { useId, type ReactNode } from 'react'
import {
  DndContext,
  TouchSensor,
  MouseSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  closestCenter,
} from '@dnd-kit/core'
import {
  SortableContext,
  useSortable,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  arrayMove,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical } from 'lucide-react'
import type { Debt } from '@/lib/debts'

export function SortableAccounts({
  items,
  children,
  onOrder,
}: {
  items: Debt[]
  children: ReactNode
  onOrder: (rows: Debt[]) => void
}) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 280, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  )
  return (
    <DndContext
      id={useId()}
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={({ active, over }) => {
        if (!over || active.id === over.id) return
        const from = items.findIndex((d) => d.id === active.id),
          to = items.findIndex((d) => d.id === over.id)
        if (from >= 0 && to >= 0) onOrder(arrayMove(items, from, to))
      }}
    >
      <SortableContext items={items} strategy={verticalListSortingStrategy}>
        {children}
      </SortableContext>
    </DndContext>
  )
}

export function SortableAccount({
  item,
  children,
}: {
  item: Debt
  children: [ReactNode, ReactNode]
}) {
  const {
    setNodeRef,
    setActivatorNodeRef,
    listeners,
    attributes,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id })
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={
        'relative flex items-center gap-2 py-4 sm:gap-4 ' +
        (isDragging ? 'z-10 rounded-xl bg-emerald-50 shadow-lg' : '')
      }
    >
      <div
        className="flex min-w-0 flex-1 cursor-grab select-none items-center gap-1 active:cursor-grabbing sm:gap-3"
        {...listeners}
        onContextMenu={(e) => e.preventDefault()}
      >
        <button
          ref={setActivatorNodeRef}
          {...attributes}
          aria-label={'Mover ' + item.name}
          className="cursor-grab py-3 text-muted-foreground active:cursor-grabbing"
        >
          <GripVertical size={18} />
        </button>
        {children[0]}
      </div>
      {children[1]}
    </div>
  )
}

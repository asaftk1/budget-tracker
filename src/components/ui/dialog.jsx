import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { X } from "lucide-react"
import { cn } from '../../lib/utils';

const Dialog = DialogPrimitive.Root

const DialogTrigger = DialogPrimitive.Trigger

// Overlay and panel classes are shared with ConfirmDialog so both kinds of dialog look the same.
export const DIALOG_OVERLAY_CLASS = "fixed inset-0 z-50 bg-foreground/45"
export const DIALOG_PANEL_CLASS = "fixed z-50 bg-card text-card-foreground p-card shadow-xl focus:outline-none"

// Radix gives focus back only to a <DialogTrigger>, but most dialogs here are opened from somewhere
// else (a button in a row, a keyboard shortcut). Remember what had focus and return to it, or to the page
// content when it is gone (the row was deleted from the dialog).
export function useReturnFocus(onOpenAutoFocus) {
  const openerRef = React.useRef(null)
  return {
    onOpenAutoFocus: (event) => {
      openerRef.current = document.activeElement
      onOpenAutoFocus?.(event)
    },
    onCloseAutoFocus: (event) => {
      event.preventDefault()
      // A page that was opened from the dialog has taken the focus already.
      if (document.activeElement && document.activeElement !== document.body) return
      const opener = openerRef.current
      const target = opener?.isConnected ? opener : document.querySelector('main')
      target?.focus()
    },
  }
}

// A sheet at the bottom of the screen on phones, where the thumb is, and a centred panel from sm up
// (centred with left-1/2 and a translate, which is fine in RTL). It scrolls inside when it is taller
// than the viewport.
const DialogContent = ({ className, children, onOpenAutoFocus, ...props }) => {
  const returnFocus = useReturnFocus(onOpenAutoFocus)

  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className={DIALOG_OVERLAY_CLASS} />
      <DialogPrimitive.Content
        className={cn(
          DIALOG_PANEL_CLASS,
          "inset-x-0 bottom-0 max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-t-dialog",
          "sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[calc(100%-2rem)] sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-dialog",
          className
        )}
        aria-describedby={undefined} // no dialog here has a description to point at
        {...props}
        {...returnFocus}
      >
        {children}
        <DialogPrimitive.Close
          aria-label="סגור"
          className="absolute end-2 top-2 inline-flex size-touch items-center justify-center rounded-control text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:end-4 sm:top-4 sm:size-9"
        >
          <X className="h-4 w-4" />
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}

const DialogHeader = ({ className, ...props }) => (
  <div className={cn("flex flex-col space-y-1.5 text-start", className)} {...props} />
)

const DialogTitle = React.forwardRef(({ className, ...props }, ref) => (
  <DialogPrimitive.Title ref={ref} className={cn("text-section", className)} {...props} />
))
DialogTitle.displayName = "DialogTitle"

export {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
}

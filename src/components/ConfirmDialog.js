import React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Button } from "./ui/button";
import { DIALOG_OVERLAY_CLASS, DIALOG_PANEL_CLASS, useReturnFocus } from "./ui/dialog";
import { cn } from "../lib/utils";

// Delete confirmation. Built on the same Radix dialog as ui/dialog.jsx, which keeps focus inside and
// closes on Escape. A click outside does nothing: an alert dialog needs an answer.
// The "confirm" and "cancel" class names are kept: tests select the buttons by them.
const ConfirmDialog = ({ message, onConfirm, onCancel }) => {
  const returnFocus = useReturnFocus();

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => { if (!open) onCancel(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={DIALOG_OVERLAY_CLASS} />
        <DialogPrimitive.Content
          role="alertdialog"
          aria-modal="true"
          aria-describedby={undefined}
          onPointerDownOutside={(e) => e.preventDefault()}
          {...returnFocus}
          className={cn(
            DIALOG_PANEL_CLASS,
            "left-1/2 top-1/2 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-dialog"
          )}
        >
          <DialogPrimitive.Title className="mb-6 text-base font-medium">{message}</DialogPrimitive.Title>
          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" className="cancel" onClick={onCancel}>ביטול</Button>
            <Button type="button" variant="destructive" className="confirm" onClick={onConfirm}>מחיקה</Button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
};

export default ConfirmDialog;

import { Button } from './Button'
import { Dialog } from './Dialog'

interface LeaveDialogProps {
  onStay: () => void
  onLeave: () => void
}

export function LeaveDialog({ onStay, onLeave }: LeaveDialogProps) {
  return (
    <Dialog title="Leave without saving?" onClose={onStay}>
      <p className="mt-2 text-sm text-muted">
        Your latest changes couldn't be saved. If you leave now, they will be lost.
      </p>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="quiet" onClick={onLeave}>
          Leave without saving
        </Button>
        <Button variant="primary" onClick={onStay}>
          Stay here
        </Button>
      </div>
    </Dialog>
  )
}

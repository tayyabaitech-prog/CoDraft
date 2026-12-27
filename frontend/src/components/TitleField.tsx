import { useState } from 'react'

const MAX_TITLE_LENGTH = 200

interface TitleFieldProps {
  initialTitle: string
  onChange: (title: string) => void
  onEnter: () => void
}

export function TitleField({ initialTitle, onChange, onEnter }: TitleFieldProps) {
  const [value, setValue] = useState(initialTitle)
  const [lastValid, setLastValid] = useState(initialTitle)

  function edit(next: string) {
    setValue(next)
    if (!next.trim()) return
    setLastValid(next)
    onChange(next)
  }

  return (
    <input
      value={value}
      maxLength={MAX_TITLE_LENGTH}
      aria-label="Document title"
      onChange={(event) => edit(event.target.value)}
      // A document always has a title, so an emptied field goes back to the last one.
      onBlur={() => setValue(lastValid)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
          event.preventDefault()
          onEnter()
        }
      }}
      className="h-10 w-full min-w-0 truncate rounded-md border border-transparent bg-transparent px-2 text-lg font-semibold hover:border-line"
    />
  )
}

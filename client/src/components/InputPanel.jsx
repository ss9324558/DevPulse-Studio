import React from 'react'
export function InputPanel({
  label,
  value,
  onChange,
  placeholder = '',
  required = false,
  readOnly = false,
  maxLength = 30000,
}) {
  const id = React.useId()
  return (
    <div className="input-field">
      <label htmlFor={id}>
        {label}
        {required ? ' *' : ''}
      </label>
      <span className="char-count">
        {value.length.toLocaleString()} / {maxLength.toLocaleString()}
      </span>
      <textarea
        id={id}
        readOnly={readOnly}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={maxLength}
        placeholder={placeholder}
        required={required}
        spellCheck="false"
      />
    </div>
  )
}

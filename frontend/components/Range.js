"use client";
// <input type=range> whose filled part follows the thumb (the track fill uses the --p CSS variable defined in glass.css)
export default function Range({ value, min = 0, max = 100, onChange, ...rest }) {
  const p = ((value - min) / (max - min)) * 100;
  return <input type="range" min={min} max={max} value={value} onChange={onChange} style={{ "--p": `${p}%` }} {...rest} />;
}

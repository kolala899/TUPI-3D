import React from "react";
import type { FileSlotMap } from "./useAppState";
export function OutputFileList({ files }: { files: FileSlotMap }): React.ReactElement | null {
  const list = Object.values(files ?? {});
  if (!list.length) return null;
  return (
    <ul style={{ fontSize: 13, margin: 0, paddingLeft: 18 }}>
      {list.map((f) => (
        <li key={f.path}>{f.url ? <a href={f.url} download={f.name} style={{ color: "#2563eb" }}>{f.name}</a> : f.name}{f.size ? ` · ${(f.size / 1024).toFixed(1)} KB` : ""}</li>
      ))}
    </ul>
  );
}

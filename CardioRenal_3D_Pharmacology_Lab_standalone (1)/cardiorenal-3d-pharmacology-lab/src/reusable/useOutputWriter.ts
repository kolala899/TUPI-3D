import { outputStore, notifyOutputs } from "./useAppState";
// Standalone build: "writing an output" downloads the file and lists it in the session.
export function useOutputWriter() {
  const writeOutput = async (slot: string, filename: string, content: string | Blob | ArrayBuffer) => {
    let blob: Blob;
    if (typeof content === "string" && content.startsWith("data:")) blob = await (await fetch(content)).blob();
    else if (typeof content === "string") blob = new Blob([content], { type: filename.endsWith(".md") ? "text/markdown" : "text/plain" });
    else blob = content instanceof Blob ? content : new Blob([content]);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    outputStore.files = { ...outputStore.files, [slot]: { path: filename, name: filename, url, size: blob.size } };
    notifyOutputs();
    return { ok: true, path: filename };
  };
  return { writeOutput };
}

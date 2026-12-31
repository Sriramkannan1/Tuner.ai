export async function downloadFromApi(url: string, defaultFilename: string): Promise<string | null> {
  const pywebviewApi = (
    window as unknown as {
      pywebview?: {
        api?: {
          save_file_from_url?: (
            url: string,
            filename: string,
          ) => Promise<{ saved?: boolean; path?: string; cancelled?: boolean; error?: string }>;
        };
      };
    }
  ).pywebview?.api;

  if (pywebviewApi?.save_file_from_url) {
    const res = await pywebviewApi.save_file_from_url(url, defaultFilename);
    if (res?.saved && res.path) {
      return res.path;
    }
    if (res?.cancelled) {
      return null;
    }
    if (res?.error) {
      throw new Error(res.error);
    }
  }

  // Fallback for standard browser mode
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`Download failed (${resp.status})`);
  }
  const blob = await resp.blob();
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objUrl;
  a.download = defaultFilename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objUrl);
  return defaultFilename;
}

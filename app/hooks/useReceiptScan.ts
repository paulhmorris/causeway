import { useCallback, useRef, useState } from "react";

import { parseReceiptText, type ParsedReceipt } from "~/lib/receipt-ocr";

export type ScanStatus = "idle" | "scanning" | "done" | "error";

export type ScanState = {
  status: ScanStatus;
  /** Recognition progress, 0–1, while status is "scanning". */
  progress: number;
  result: ParsedReceipt | null;
  error: string | null;
};

/** Formats Tesseract's image decoder can read. HEIC and others fail inside the worker. */
export const SCANNABLE_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/bmp"];

const INITIAL: ScanState = { status: "idle", progress: 0, result: null, error: null };

/** OCR a receipt in the browser with Tesseract.js, loaded lazily so it stays out of SSR and the main bundle. */
export function useReceiptScan() {
  const [state, setState] = useState<ScanState>(INITIAL);
  // Guards against overlapping scans if the button is double-triggered.
  const runningRef = useRef(false);

  const reset = useCallback(() => setState(INITIAL), []);

  const scan = useCallback(async (file: File): Promise<ParsedReceipt | null> => {
    if (runningRef.current) return null;
    if (!SCANNABLE_IMAGE_TYPES.includes(file.type)) {
      setState({
        status: "error",
        progress: 0,
        result: null,
        error: "Use a JPEG, PNG, or WebP image to scan a receipt.",
      });
      return null;
    }
    runningRef.current = true;
    setState({ status: "scanning", progress: 0, result: null, error: null });

    try {
      const { default: Tesseract } = await import("tesseract.js");
      const { data } = await Tesseract.recognize(file, "eng", {
        // Without this, tesseract.js rethrows job failures as uncaught errors after rejecting the promise.
        errorHandler: () => {},
        logger: (message) => {
          if (message.status === "recognizing text") {
            setState((s) => ({ ...s, progress: message.progress }));
          }
        },
      });

      const result = parseReceiptText(data.text);
      setState({ status: "done", progress: 1, result, error: null });
      return result;
    } catch {
      setState({
        status: "error",
        progress: 0,
        result: null,
        error: "Couldn't read that image. Enter the details by hand.",
      });
      return null;
    } finally {
      runningRef.current = false;
    }
  }, []);

  return { ...state, scan, reset };
}

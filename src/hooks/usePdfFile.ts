import { useEffect, useState } from 'react';
import { deletePurchaseOrderPdf, writePurchaseOrderPdf } from '../services/purchaseOrderPdfService';

export interface PdfFile {
  /** The written file; null while it's being written, or when there's no PDF. */
  path: string | null;
  hasError: boolean;
  /** For the viewer to report it couldn't display the file. */
  setError: () => void;
  /** Writes the file again after an error. */
  retry: () => void;
}

/**
 * Writes a base64 PDF to a file for the PDF viewer (FullHeightPdf), again
 * whenever the PDF changes, and deletes each file once it's replaced or the
 * screen closes. A null PDF writes nothing.
 */
export function usePdfFile(name: string, base64: string | null): PdfFile {
  const [path, setPath] = useState<string | null>(null);
  const [hasError, setHasError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!base64) {
      setPath(null);
      return;
    }
    let isCancelled = false;
    setHasError(false);
    writePurchaseOrderPdf(name, base64)
      .then((written) => {
        if (isCancelled) {
          deletePurchaseOrderPdf(written);
          return;
        }
        setPath(written);
      })
      .catch((error) => {
        console.error('Failed to write the PDF:', error);
        if (!isCancelled) {
          setHasError(true);
        }
      });
    return () => {
      isCancelled = true;
    };
  }, [name, base64, attempt]);

  useEffect(
    () => () => {
      if (path) {
        deletePurchaseOrderPdf(path);
      }
    },
    [path],
  );

  return {
    path,
    hasError,
    setError: () => setHasError(true),
    retry: () => setAttempt((current) => current + 1),
  };
}

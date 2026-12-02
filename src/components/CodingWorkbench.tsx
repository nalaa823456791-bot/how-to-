import React, { useMemo, useState } from 'react';
import { Check, Code2, Copy, Download, Eye, X } from 'lucide-react';
import type { ExtractedCodeBlock } from '../types/chat';
import { isPreviewableLanguage } from '../utils/codeExtractor';

interface CodingWorkbenchProps {
  blocks: ExtractedCodeBlock[];
  selectedBlockId: string | null;
  onSelectBlock: (id: string) => void;
  onClose?: () => void;
}

export const CodingWorkbench: React.FC<CodingWorkbenchProps> = ({
  blocks,
  selectedBlockId,
  onSelectBlock,
  onClose,
}) => {
  const [viewMode, setViewMode] = useState<'code' | 'preview'>('code');
  const [copied, setCopied] = useState(false);

  const activeBlock = useMemo(() => {
    if (blocks.length === 0) return null;
    return blocks.find((b) => b.id === selectedBlockId) ?? blocks[blocks.length - 1];
  }, [blocks, selectedBlockId]);

  const canPreview = activeBlock ? isPreviewableLanguage(activeBlock.language) : false;
  const effectiveView = canPreview && viewMode === 'preview' ? 'preview' : 'code';

  const handleCopy = async () => {
    if (!activeBlock) return;
    try {
      await navigator.clipboard.writeText(activeBlock.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleDownload = () => {
    if (!activeBlock) return;
    const blob = new Blob([activeBlock.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = activeBlock.filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const lines = useMemo(() => {
    if (!activeBlock) return [];
    return activeBlock.code.split('\n');
  }, [activeBlock]);

  const previewDoc = useMemo(() => {
    if (!activeBlock) return '';
    if (activeBlock.language === 'svg') {
      return `<!doctype html><html><body style="margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#f8fafc;">${activeBlock.code}</body></html>`;
    }
    if (activeBlock.language === 'html') {
      let html = activeBlock.code;
      const cssBlocks = blocks.filter((b) => b.language === 'css');
      const jsBlocks = blocks.filter((b) => b.language === 'js' || b.language === 'javascript');

      if (cssBlocks.length > 0 && !html.includes(cssBlocks[0].code)) {
        const styleTag = `<style>\n${cssBlocks.map((b) => b.code).join('\n')}\n</style>`;
        html = html.includes('</head>')
          ? html.replace('</head>', `${styleTag}\n</head>`)
          : `${styleTag}\n${html}`;
      }
      if (jsBlocks.length > 0 && !html.includes(jsBlocks[0].code)) {
        const scriptTag = `<script>\n${jsBlocks.map((b) => b.code).join('\n')}\n</script>`;
        html = html.includes('</body>')
          ? html.replace('</body>', `${scriptTag}\n</body>`)
          : `${html}\n${scriptTag}`;
      }
      return html;
    }
    return activeBlock.code;
  }, [activeBlock, blocks]);

  return (
    <aside className="flex flex-col h-full bg-white dark:bg-slate-950 border-l border-slate-200 dark:border-slate-800">
      {/* Workbench Header */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <Code2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <span className="text-sm font-semibold text-slate-900 dark:text-white truncate font-display">
            Code Workbench
          </span>
          {activeBlock && (
            <>
              <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                /
              </span>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                {activeBlock.filename}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {canPreview && (
            <div className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setViewMode('code')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  effectiveView === 'code'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>Code</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('preview')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  effectiveView === 'preview'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Preview</span>
              </button>
            </div>
          )}

          {activeBlock && (
            <>
              <button
                type="button"
                onClick={handleCopy}
                title="Copy code"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleDownload}
                title="Download file"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close workbench"
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Block Switcher Tabs when multiple code blocks exist */}
      {blocks.length > 1 && (
        <div className="flex items-center gap-1.5 px-4 py-2 border-b border-slate-200 dark:border-slate-800 overflow-x-auto bg-slate-50/70 dark:bg-slate-900/40">
          {blocks.map((block, i) => {
            const active = activeBlock?.id === block.id;
            return (
              <button
                key={block.id}
                type="button"
                onClick={() => onSelectBlock(block.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-mono transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-blue-600 text-white font-medium'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
              >
                {i + 1}. {block.filename}
              </button>
            );
          })}
        </div>
      )}

      {/* Workbench Content */}
      <div className="flex-1 min-h-0 overflow-hidden bg-slate-950">
        {!activeBlock ? (
          <div className="h-full flex flex-col items-center justify-center p-8 text-center bg-slate-50/60 dark:bg-slate-950">
            <div className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-center mb-3">
              <Code2 className="w-5 h-5 text-slate-400" />
            </div>
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              No code snippet selected yet
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-xs leading-relaxed">
              Ask for code, components, scripts, or HTML layouts in the Coding workspace to inspect, copy, download, or preview them here.
            </p>
          </div>
        ) : effectiveView === 'preview' ? (
          <iframe
            title="Live HTML Preview"
            sandbox="allow-scripts"
            srcDoc={previewDoc}
            className="w-full h-full bg-white border-0"
          />
        ) : (
          <div className="h-full overflow-auto p-4 font-mono text-[13px] leading-6 text-slate-100">
            <table className="w-full border-collapse">
              <tbody>
                {lines.map((line, index) => (
                  <tr key={index} className="hover:bg-slate-900/70">
                    <td className="select-none pr-4 text-right text-slate-600 tabular-nums align-top w-10">
                      {index + 1}
                    </td>
                    <td className="whitespace-pre text-slate-100">{line || ' '}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </aside>
  );
};

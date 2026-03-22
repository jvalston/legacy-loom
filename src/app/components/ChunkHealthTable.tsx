import React from 'react';
import { ChunkReport } from './TextProcessor';
import { CheckCircle2, XCircle, AlertCircle, AlertTriangle } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';

interface ChunkHealthTableProps {
  reports: ChunkReport[];
}

export function ChunkHealthTable({ reports }: ChunkHealthTableProps) {
  if (reports.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Chunk Health</CardTitle>
          <CardDescription>No chunks analyzed yet. Enable chunking and process text to see chunk health report.</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Chunk Health Report</CardTitle>
        <CardDescription>Detailed quality analysis for each chunk</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="overflow-auto max-h-[600px]">
          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 border-b">
              <tr>
                <th className="text-left p-2 font-semibold">Chunk</th>
                <th className="text-right p-2 font-semibold">Characters</th>
                <th className="text-right p-2 font-semibold">Turns</th>
                <th className="text-right p-2 font-semibold">User</th>
                <th className="text-right p-2 font-semibold">Assistant</th>
                <th className="text-center p-2 font-semibold">Readiness</th>
                <th className="text-left p-2 font-semibold">Notes</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((report) => (
                <tr 
                  key={report.chunkIndex}
                  className="border-b hover:bg-slate-50 dark:hover:bg-slate-900"
                >
                  <td className="p-2">
                    <span className="font-medium">#{report.chunkIndex}</span>
                  </td>
                  <td className="p-2 text-right font-mono text-xs">
                    {report.charCount.toLocaleString()}
                  </td>
                  <td className="p-2 text-right">
                    {report.turns}
                  </td>
                  <td className="p-2 text-right text-blue-600 dark:text-blue-400">
                    {report.nanaLines}
                  </td>
                  <td className="p-2 text-right text-purple-600 dark:text-purple-400">
                    {report.assistantLines}
                  </td>
                  <td className="p-2">
                    <div className="flex items-center justify-center gap-1">
                      {report.readiness === 'ready' && (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-green-600 dark:text-green-400" />
                          <span className="text-xs text-green-600 dark:text-green-400 font-medium">Ready</span>
                        </>
                      )}
                      {report.readiness === 'needs-split' && (
                        <>
                          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                          <span className="text-xs text-amber-600 dark:text-amber-400 font-medium">Split</span>
                        </>
                      )}
                      {report.readiness === 'low-signal' && (
                        <>
                          <AlertCircle className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                          <span className="text-xs text-orange-600 dark:text-orange-400 font-medium">Low</span>
                        </>
                      )}
                      {report.readiness === 'missing-roles' && (
                        <>
                          <XCircle className="w-4 h-4 text-red-600 dark:text-red-400" />
                          <span className="text-xs text-red-600 dark:text-red-400 font-medium">Error</span>
                        </>
                      )}
                    </div>
                  </td>
                  <td className="p-2 text-xs text-slate-600 dark:text-slate-400">
                    {report.notes.map((note, idx) => (
                      <div key={idx}>{note}</div>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Summary Stats */}
        <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700">
          <div className="grid grid-cols-4 gap-4">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Total Chunks</p>
              <p className="text-lg font-bold">{reports.length}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Ready</p>
              <p className="text-lg font-bold text-green-600 dark:text-green-400">
                {reports.filter(r => r.readiness === 'ready').length}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Needs Attention</p>
              <p className="text-lg font-bold text-amber-600 dark:text-amber-400">
                {reports.filter(r => r.readiness !== 'ready').length}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Success Rate</p>
              <p className="text-lg font-bold">
                {((reports.filter(r => r.readiness === 'ready').length / reports.length) * 100).toFixed(0)}%
              </p>
            </div>
          </div>
        </div>

        {/* Duplicates Info */}
        {reports.some(r => r.duplicatesRemoved > 0) && (
          <div className="mt-4 p-3 bg-blue-50 dark:bg-blue-950 rounded border border-blue-200 dark:border-blue-800">
            <p className="text-sm text-blue-800 dark:text-blue-200">
              <strong>Deduplication:</strong> Removed{' '}
              <strong>{reports.reduce((sum, r) => sum + r.duplicatesRemoved, 0)}</strong>{' '}
              duplicate messages during processing
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
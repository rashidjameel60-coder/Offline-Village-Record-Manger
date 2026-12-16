import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import type { LangCode } from '../lib/i18n';

interface OfflineIndicatorProps {
  lang: LangCode;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ lang }) => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="no-print fixed bottom-4 start-4 z-50 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900 shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-700" />
      <span>
        {lang === 'ur'
          ? 'آف لائن موڈ — تمام ریکارڈز کمپیوٹر میں محفوظ ہو رہے ہیں'
          : 'Offline Mode — All records are saved locally'}
      </span>
    </div>
  );
};

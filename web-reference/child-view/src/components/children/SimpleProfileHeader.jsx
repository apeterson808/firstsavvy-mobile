import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { Star, Gift } from 'lucide-react';

const AVATAR_COLORS = [
  { id: 'sky-blue', bg: 'bg-sky-blue', text: 'text-white' },
  { id: 'soft-green', bg: 'bg-soft-green', text: 'text-slate-800' },
  { id: 'pink', bg: 'bg-pink', text: 'text-white' },
  { id: 'orange', bg: 'bg-orange', text: 'text-white' },
  { id: 'yellow', bg: 'bg-yellow', text: 'text-slate-800' },
  { id: 'peach', bg: 'bg-peach', text: 'text-slate-800' },
  { id: 'lavender', bg: 'bg-lavender', text: 'text-slate-800' },
  { id: 'forest-green', bg: 'bg-forest-green', text: 'text-white' },
  { id: 'burgundy', bg: 'bg-burgundy', text: 'text-white' },
  { id: 'olive', bg: 'bg-olive', text: 'text-white' },
  { id: 'brown', bg: 'bg-brown', text: 'text-white' },
  { id: 'slate', bg: 'bg-slate-500', text: 'text-white' },
];

function getAvatarColorForChild(avatarUrl) {
  if (avatarUrl && avatarUrl.startsWith('color:')) {
    const colorId = avatarUrl.replace('color:', '');
    return AVATAR_COLORS.find(c => c.id === colorId) || AVATAR_COLORS.find(c => c.id === 'slate');
  }
  return AVATAR_COLORS.find(c => c.id === 'slate');
}

export function SimpleProfileHeader({ child, starsBalance = 0, starsPending = 0, onCashIn, onViewAsChild }) {
  return (
    <div className="mb-5">
      {/* Name + details + star balance */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {/* Avatar shown inline with name */}
          <div className="w-16 h-16 rounded-full overflow-hidden flex-shrink-0">
              {child.avatar_url && !child.avatar_url.startsWith('color:') ? (
                <img
                  src={child.avatar_url}
                  alt={child.display_name || child.first_name || 'Avatar'}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className={cn(
                  'w-full h-full flex items-center justify-center',
                  getAvatarColorForChild(child.avatar_url).bg,
                  getAvatarColorForChild(child.avatar_url).text
                )}>
                  <span className="text-lg font-bold">
                    {(child.first_name?.[0] || child.display_name?.[0] || '?').toUpperCase()}
                    {(child.last_name?.[0] || '').toUpperCase()}
                  </span>
                </div>
              )}
            </div>
          <div className="min-w-0">
            <h2 className="text-2xl font-semibold text-slate-900 leading-tight">
              {child.display_name || `${child.first_name} ${child.last_name}`}
            </h2>
            <div className="flex items-center gap-2 mt-1.5">
              <Badge variant="secondary" className="text-xs font-normal">
                Beginner
              </Badge>
              {onViewAsChild && (
                <button
                  onClick={onViewAsChild}
                  className="text-xs text-slate-400 hover:text-slate-600 underline-offset-2 hover:underline transition-colors"
                >
                  View as Child
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Star balance */}
        <div className="relative flex-shrink-0">
          <button
            onClick={onCashIn}
            disabled={!onCashIn}
            className="group relative flex items-center gap-2 bg-amber-500 rounded-2xl shadow-xl border-2 border-amber-600 px-3 py-4 hover:bg-amber-400 active:scale-95 transition-all disabled:cursor-default disabled:hover:bg-amber-500 disabled:active:scale-100"
            title="Cash in stars"
          >
            <Star className="w-6 h-6 text-white fill-white drop-shadow-md shrink-0" />
            <p className="text-2xl font-black text-white leading-none" style={{ textShadow: '0 2px 10px rgba(0,0,0,0.3)' }}>{starsBalance}</p>
            {onCashIn && (
              <span className="absolute -bottom-2 -right-2 w-6 h-6 bg-amber-700 rounded-full flex items-center justify-center shadow-md group-hover:bg-amber-800 transition-colors">
                <Gift className="w-3.5 h-3.5 text-white" />
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

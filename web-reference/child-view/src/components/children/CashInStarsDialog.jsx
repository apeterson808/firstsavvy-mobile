import { useState, useEffect } from 'react';
import { ShoppingBag, Star, Minus, Plus, MapPin, Plane } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { rewardsAPI } from '@/api/rewards';

export function CashInStarsDialog({
  open,
  onOpenChange,
  childProfile,
  activeTrip = null,
  tripStars = 0,
  onSuccess,
  isParentView = false,
}) {
  const [stars, setStars] = useState(1);
  const [itemName, setItemName] = useState('');
  const [storeName, setStoreName] = useState('');
  const [loading, setLoading] = useState(false);

  const normalBalance = childProfile?.stars_balance ?? 0;
  const totalAvailable = normalBalance + (activeTrip ? tripStars : 0);

  useEffect(() => {
    if (open) {
      setStars(1);
      setItemName('');
      setStoreName('');
    }
  }, [open]);

  const handleOpenChange = (val) => {
    if (!val) {
      setStars(1);
      setItemName('');
      setStoreName('');
    }
    onOpenChange(val);
  };

  const clampedStars = Math.min(Math.max(stars, 1), totalAvailable);
  const starsFromNormal = Math.min(clampedStars, normalBalance);
  const starsFromTrip = clampedStars - starsFromNormal;
  const normalRemaining = normalBalance - starsFromNormal;
  const tripRemaining = tripStars - starsFromTrip;

  const canAfford = clampedStars <= totalAvailable && totalAvailable > 0;
  const canSubmit = itemName.trim().length > 0 && canAfford && clampedStars >= 1;

  const handleCashIn = async () => {
    if (!canSubmit) return;
    setLoading(true);
    try {
      if (isParentView) {
        await rewardsAPI.cashInStarsInstantly(childProfile.id, {
          stars: clampedStars,
          itemName: itemName.trim(),
          storeName: storeName.trim() || null,
          tripId: starsFromTrip > 0 && activeTrip ? activeTrip.id : null,
        });
        toast.success(`Cashed in ${clampedStars} ${clampedStars === 1 ? 'star' : 'stars'} for "${itemName.trim()}"`);
      } else {
        const result = await rewardsAPI.cashInStars(childProfile.id, {
          stars: clampedStars,
          itemName: itemName.trim(),
          storeName: storeName.trim() || null,
          tripId: starsFromTrip > 0 && activeTrip ? activeTrip.id : null,
        });
        toast.success(`Request sent! A parent needs to approve cashing in ${clampedStars} ${clampedStars === 1 ? 'star' : 'stars'} for "${result.item_name}".`);
      }
      handleOpenChange(false);
      if (onSuccess) onSuccess();
    } catch (err) {
      toast.error(err.message || 'Failed to cash in stars');
    } finally {
      setLoading(false);
    }
  };

  const setStarsValue = (val) => {
    const num = parseInt(val, 10);
    if (isNaN(num)) return;
    setStars(Math.min(totalAvailable, Math.max(1, num)));
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-sm" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-rose-500" />
            Cash In Stars
          </DialogTitle>
          <DialogDescription>
            Use stars for something being purchased right now.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Balance summary */}
          <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2.5 space-y-1">
            <div className="flex items-center justify-between text-sm">
              <span className="text-amber-700 font-medium">Regular stars</span>
              <div className="flex items-center gap-1">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                <span className="font-bold text-amber-800">{normalBalance}</span>
              </div>
            </div>
            {activeTrip && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-sky-600 font-medium flex items-center gap-1">
                  <Plane className="h-3.5 w-3.5" />
                  {activeTrip.name} trip stars
                </span>
                <div className="flex items-center gap-1">
                  <Star className="h-3.5 w-3.5 fill-sky-400 text-sky-400" />
                  <span className="font-bold text-sky-700">{tripStars}</span>
                </div>
              </div>
            )}
          </div>

          {/* Item name */}
          <div className="space-y-1.5">
            <Label className="text-sm font-medium">
              What are they getting? <span className="text-red-500">*</span>
            </Label>
            <Input
              placeholder="e.g. LEGO set"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              className="text-sm"
              autoComplete="off"
            />
          </div>

          {/* Store name */}
          <div className="space-y-1.5">
            <Label className="text-sm font-medium flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-slate-400" />
              Where? (optional)
            </Label>
            <Input
              placeholder="e.g. Target, movie theater"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              className="text-sm"
              autoComplete="off"
            />
          </div>

          {/* Star amount stepper */}
          <div className="space-y-1.5">
            <Label className="text-sm font-medium">Stars to cash in</Label>
            <div className="flex items-center gap-3">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-9 w-9 shrink-0"
                onClick={() => setStars(Math.max(1, clampedStars - 1))}
                disabled={clampedStars <= 1}
              >
                <Minus className="w-4 h-4" />
              </Button>
              <div className="flex items-center gap-2 flex-1 justify-center">
                <Star className="w-5 h-5 fill-yellow-400 text-yellow-400 shrink-0" />
                <Input
                  type="number"
                  min={1}
                  max={totalAvailable}
                  value={clampedStars}
                  onChange={(e) => setStarsValue(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  className="w-16 text-center text-xl font-bold text-slate-800 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-9 w-9 shrink-0"
                onClick={() => setStars(Math.min(totalAvailable, clampedStars + 1))}
                disabled={clampedStars >= totalAvailable}
              >
                <Plus className="w-4 h-4" />
              </Button>
            </div>

            {/* Balance after preview */}
            <div className="rounded-lg border bg-slate-50 border-slate-200 px-3 py-2 space-y-1">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-500">Regular stars remaining</span>
                <div className="flex items-center gap-1">
                  <Star className={`h-3.5 w-3.5 ${normalRemaining >= 0 ? 'fill-amber-400 text-amber-400' : 'fill-red-400 text-red-400'}`} />
                  <span className={`font-semibold ${normalRemaining >= 0 ? 'text-slate-700' : 'text-red-600'}`}>
                    {normalRemaining}
                  </span>
                </div>
              </div>
              {activeTrip && starsFromTrip > 0 && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-sky-600 flex items-center gap-1">
                    <Plane className="h-3.5 w-3.5" />
                    Trip stars remaining
                  </span>
                  <div className="flex items-center gap-1">
                    <Star className="h-3.5 w-3.5 fill-sky-400 text-sky-400" />
                    <span className="font-semibold text-sky-700">{tripRemaining}</span>
                  </div>
                </div>
              )}
              {activeTrip && starsFromTrip > 0 && (
                <p className="text-[11px] text-sky-600 pt-0.5">
                  {starsFromTrip} {starsFromTrip === 1 ? 'star' : 'stars'} will come from your {activeTrip.name} trip
                </p>
              )}
            </div>

            {!canAfford && (
              <p className="text-xs text-red-600 font-medium text-center">
                Not enough stars — you have {totalAvailable} total
              </p>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => handleOpenChange(false)} disabled={loading}>
            Cancel
          </Button>
          <Button
            onClick={handleCashIn}
            disabled={!canSubmit || loading}
            className="bg-rose-500 hover:bg-rose-600 text-white font-semibold shadow-md shadow-rose-200"
          >
            <ShoppingBag className="w-4 h-4 mr-2" />
            {isParentView ? `Cash In ${clampedStars} ${clampedStars === 1 ? 'Star' : 'Stars'}` : `Request ${clampedStars} ${clampedStars === 1 ? 'Star' : 'Stars'}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

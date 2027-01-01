import React from 'react';
import { ComposedMealProfile, PlayerSkinId, SnipRecord } from '../types/game';
import { RotatableSpecimenStage } from './RotatableSpecimenStage';
import { useDialogFocus } from '../utils/useDialogFocus';

interface SpecimenInspectModalProps {
  isOpen: boolean;
  onClose: () => void;
  mealProfile: ComposedMealProfile;
  playerSkinId?: PlayerSkinId;
  latestRecord?: SnipRecord | null;
  onEditLoadout: () => void;
  onStartPrecisionTrial: () => void;
  onSelectStarter?: (sideId: string) => void;
}

export const SpecimenInspectModal: React.FC<SpecimenInspectModalProps> = ({
  isOpen,
  onClose,
  mealProfile,
  playerSkinId = 'ol_nancy',
  latestRecord,
  onEditLoadout,
  onStartPrecisionTrial,
  onSelectStarter
}) => {
  const panelRef = useDialogFocus(isOpen, onClose);

  if (!isOpen) return null;

  return (
    <div
      ref={panelRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Full-screen Poop Inspection Mode"
      className="card-slide-in fixed inset-x-0 lg:left-56 top-0 lg:top-13 bottom-[calc(4rem+env(safe-area-inset-bottom))] lg:bottom-0 z-[45] overscroll-contain outline-none"
    >
      <RotatableSpecimenStage
        mealProfile={mealProfile}
        playerSkinId={playerSkinId}
        variant="fullscreen"
        active={isOpen}
        latestRecord={latestRecord}
        onClose={onClose}
        onEditLoadout={onEditLoadout}
        onStartPrecisionTrial={onStartPrecisionTrial}
        onSelectStarter={onSelectStarter}
        className="w-full h-full"
      />
    </div>
  );
};

import { useEffect } from "react";

export default function MoonDetailModal({ moon, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="modal-overlay">
      <div className="modal-info-top">
        <div className="modal-date">{moon.dateLabel}</div>
        <div className="modal-phase-name">{moon.phaseName}</div>
        <div className="modal-illum">Illumination: {moon.illumination}</div>
      </div>
      <div className="modal-spacer" />
      <div className="modal-bottom">
        <div className="modal-hint">Drag to rotate - Press Esc to close</div>
        <button className="back-btn" onClick={onClose}>&#8592; Back</button>
      </div>
    </div>
  );
}

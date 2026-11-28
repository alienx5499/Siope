// Type set on a blank paper notice drawn in an illustration: a generic shutdown order, Hindi first
// with English under it. It is an illustration, so no order number, authority or date. The host
// must be position: relative around the image; the box is the paper's position on the image, in %.
// Sizes follow the paper's own width (container units) and the text hides when the paper is too small.
export type PaperBox = { left: number; top: number; width: number; height: number; rotate: number };

export function Notice({ box, full = false }: { box: PaperBox; full?: boolean }) {
  return (
    <div
      className={`notice-type${full ? " full" : ""}`}
      style={{ left: `${box.left}%`, top: `${box.top}%`, width: `${box.width}%`, height: `${box.height}%`, rotate: `${box.rotate}deg` }}
      aria-hidden="true"
    >
      <div className="nt">
        <p className="nt-title" lang="hi">आदेश</p>
        <p className="nt-en">ORDER</p>
        {full && (
          <>
            <p className="nt-body" lang="hi">मोबाइल इंटरनेट बंद</p>
            <p className="nt-body">Mobile internet services suspended in this district</p>
          </>
        )}
        <p className="nt-time" lang="hi">48 घंटे</p>
        <p className="nt-en nt-hours">48 HOURS</p>
        <span className="nt-stamp" />
      </div>
    </div>
  );
}

import './QuickView.css'
export default function QuickDrawer({ dialogRef, headingRef, insideRef }) {
  return (
    <dialog ref={dialogRef} id="drawer" aria-labelledby="heading">
      <div className="row">
        <span className="title" id="heading" ref={headingRef} />
        <button
          type="button"
          aria-label="Close"
          onClick={() => dialogRef.current?.close()}
          style={{ fontSize: '26px' }}
        >
          ×
        </button>
      </div>
      <div id="inside" ref={insideRef} />
    </dialog>
  )
}


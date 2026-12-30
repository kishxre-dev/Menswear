import rackVideo from '../../assets/occasions/Man_pushing_clothing_rack_a49cd991.mp4'

export default function GarmentRackBar({ products = [] }) {
  if (!products.length) return null

  return (
    <div className="ohRackStage" aria-hidden="true">
      <div className="ohRackTrack">
        <video
          className="ohRackVideo"
          src={rackVideo}
          autoPlay
          loop
          muted
          playsInline
        />
      </div>
    </div>
  )
}

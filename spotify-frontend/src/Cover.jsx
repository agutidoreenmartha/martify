import { MusicIcon } from "./Icons";
import { gradientFor } from "./colors";
import { fileUrl } from "./api";

// How big the music note is for each cover size
const ICON_SIZES = { small: 16, medium: 22, large: 40, big: 64 };

// A cover square. It shows, in this order:
//  1. the picture at `url`, if there is one
//  2. a collage of up to 4 song covers (or the first one) taken from `songs`
//  3. a coloured square with a music note, coloured from `name`
export default function Cover({ url, songs = [], name = "", size = "small" }) {
  const className = `cover ${size}`;

  if (url) {
    return (
      <div className={className}>
        <img src={fileUrl(url)} alt="" />
      </div>
    );
  }

  // the different covers among the songs, without repeats
  const covers = [...new Set(songs.map((song) => song.coverUrl).filter(Boolean))];

  if (covers.length >= 4) {
    return (
      <div className={`${className} mosaic`}>
        {covers.slice(0, 4).map((cover) => (
          <img key={cover} src={fileUrl(cover)} alt="" />
        ))}
      </div>
    );
  }

  if (covers.length > 0) {
    return (
      <div className={className}>
        <img src={fileUrl(covers[0])} alt="" />
      </div>
    );
  }

  return (
    <div className={className} style={{ background: gradientFor(name) }}>
      <MusicIcon size={ICON_SIZES[size]} />
    </div>
  );
}

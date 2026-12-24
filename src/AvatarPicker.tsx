import { useEffect, useRef, useState } from "react";
import { classic, Portrait, preset, portraits } from "./Visual";
import { report } from "./model";

async function decode(file: File) {
  if (file.size > 12 * 1024 * 1024) throw Error("Máximo 12 MB");
  const bytes = new Uint8Array(await file.slice(0, 32).arrayBuffer());
  const header = String.fromCharCode(...bytes);
  if (
    !/^\x89PNG\r\n\x1a\n|^\xff\xd8\xff|^RIFF[\s\S]{4}WEBP|^[\s\S]{4}ftyp(heic|heix|mif1|hevc)/.test(
      header,
    )
  )
    throw Error("Formato no válido");
  const image = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });
  if (
    image.width * image.height > 36000000 ||
    Math.max(image.width, image.height) > 12000
  ) {
    image.close();
    throw Error("Máximo 36 MP y 12000 px por lado");
  }
  return image;
}
function encode(canvas: HTMLCanvasElement) {
  for (const type of ["webp", "jpeg"])
    for (const quality of [0.91, 0.8, 0.65, 0.45, 0.25]) {
      const data = canvas.toDataURL("image/" + type, quality);
      if (data.startsWith("data:image/" + type + ";") && data.length < 80000)
        return data;
    }
  throw Error("No se pudo comprimir la imagen");
}
export function AvatarPicker({
  avatar,
  photo,
}: {
  avatar: string;
  photo?: string;
}) {
  const initial = avatar === "photo" ? avatar : preset(avatar);
  const [selected, select] = useState(initial),
    [category, tab] = useState(
      initial === "photo" ? 2 : Object.hasOwn(classic, initial) ? 0 : 1,
    ),
    [image, set] = useState<ImageBitmap>(),
    [result, save] = useState(""),
    [busy, wait] = useState(false);
  const [zoom, Z] = useState(1),
    [x, X] = useState(0),
    [y, Y] = useState(0);
  const custom = category === 2;
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => () => image?.close(), [image]);
  useEffect(() => {
    if (!image || !canvas.current) return;
    const ctx = canvas.current.getContext("2d")!;
    const side = Math.min(image.width, image.height) / zoom;
    ctx.clearRect(0, 0, 256, 256);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(
      image,
      ((image.width - side) * (1 + x)) / 2,
      ((image.height - side) * (1 + y)) / 2,
      side,
      side,
      0,
      0,
      256,
      256,
    );
  }, [image, x, y, zoom, custom]);
  async function load(file?: File) {
    if (!file || busy) return;
    wait(true);
    try {
      set(await decode(file));
      Z(1);
      X(0);
      Y(0);
    } catch (e) {
      report(
        e instanceof DOMException
          ? "Imagen dañada o incompatible con este navegador"
          : String(e),
      );
    } finally {
      wait(false);
    }
  }
  const reset = () => {
    set(undefined);
    select(initial);
    save("");
  };
  return (
    <div className="picker">
      <input type="hidden" name="avatar" value={selected} />
      <input
        type="hidden"
        name="photo"
        value={selected === "photo" ? result : ""}
      />
      <div className="row">
        {["Classic Characters", "Fantasy Creatures", "Custom Image"].map(
          (t, i) => (
            <button
              type="button"
              key={t}
              aria-pressed={category === i}
              onClick={() => {
                tab(i);
                set(undefined);
              }}
            >
              {t}
            </button>
          ),
        )}
      </div>
      {!custom && (
        <small>
          Ilustraciones originales · Generadas con IA · No oficiales
        </small>
      )}
      {!custom ? (
        <div className="faces">
          {Object.entries(category === 0 ? classic : portraits).map(
            ([k, label]) => (
              <button
                type="button"
                key={k}
                aria-label={label}
                title={label}
                aria-pressed={selected === k}
                onClick={() => select(k)}
              >
                <Portrait avatar={k} />
              </button>
            ),
          )}
        </div>
      ) : (
        <div
          className="crop"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void load(e.dataTransfer.files[0]);
          }}
        >
          {image ? (
            <>
              <canvas ref={canvas} width="256" height="256" />
              {(
                [
                  ["Zoom", zoom, Z],
                  ["Horizontal", x, X],
                  ["Vertical", y, Y],
                ] as const
              ).map(([name, value, change]) => (
                <label key={name}>
                  {name}
                  <input
                    type="range"
                    min={name === "Zoom" ? 1 : -1}
                    max={name === "Zoom" ? 5 : 1}
                    step=".01"
                    value={value}
                    onChange={(e) => change(+e.target.value)}
                  />
                </label>
              ))}
              <button
                type="button"
                onClick={() => {
                  try {
                    save(encode(canvas.current!));
                    select("photo");
                    set(undefined);
                  } catch (e) {
                    report(String(e));
                  }
                }}
              >
                Confirmar recorte
              </button>
            </>
          ) : (
            <Portrait avatar={selected} photo={result || photo} />
          )}
          <small>
            Arrastra una imagen · PNG, JPEG, WebP o HEIC compatible · 12 MB
          </small>
          {["Galería o archivo", "Cámara"].map((label, i) => (
            <label key={label}>
              {label}
              <input
                type="file"
                capture={i ? "user" : undefined}
                accept="image/png,image/jpeg,image/webp,image/heic,.heic"
                disabled={busy}
                onChange={(e) => {
                  void load(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
          ))}
          <button type="button" onClick={reset}>
            Cancelar
          </button>{" "}
          <button
            type="button"
            onClick={() => {
              reset();
              select("owl");
              tab(1);
            }}
          >
            Eliminar foto
          </button>
        </div>
      )}
      <small>
        {image || busy
          ? "Confirma el recorte o cancela antes de guardar."
          : "Pulsa Guardar para aplicar la selección. Tu retrato se comparte con los participantes de la sala."}
      </small>
      {(image || busy) && <input type="hidden" name="cropPending" value="1" />}
    </div>
  );
}

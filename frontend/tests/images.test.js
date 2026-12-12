import { it, expect, vi, afterEach } from "vitest";
import { compressUpload, displayImage } from "../src/utils/images";

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("limits the delivered size and never stacks transformations", () => {
    const url = "https://res.cloudinary.com/demo/image/upload/v123/a.png";
    const optimized = displayImage(url, 880);
    expect(optimized).toBe("https://res.cloudinary.com/demo/image/upload/c_limit,w_880,f_auto,q_auto/v123/a.png");
    expect(displayImage(optimized)).toBe(optimized);
    for (const other of ["https://example.test/image/upload/v123/file.png", url + "?token=test", null]) {
        expect(displayImage(other)).toBe(other);
    }
});

it("keeps smaller and animated files untouched", async () => {
    const decode = vi.fn();
    vi.stubGlobal("createImageBitmap", decode);
    for (const file of [{type:"image/png",size:600}, {type:"image/gif",size:900000}]) {
        expect(await compressUpload(file)).toBe(file);
    }
    expect(decode).not.toHaveBeenCalled();
});

it("scales large uploads proportionally and keeps the original if conversion is larger", async () => {
    const original = { name:"sample.png", type:"image/png", size:900000 };
    const close = vi.fn(), drawImage = vi.fn();
    vi.stubGlobal("createImageBitmap", async () => ({width:4800,height:3200,close}));
    vi.spyOn(HTMLCanvasElement.prototype,"getContext").mockReturnValue({drawImage});
    vi.spyOn(HTMLCanvasElement.prototype,"toBlob")
        .mockImplementationOnce(cb => cb(new Blob(["x"],{type:"image/webp"})))
        .mockImplementationOnce(cb => cb({type:"image/webp",size:1000000}));
    const small = await compressUpload(original);
    expect(small.name).toBe("sample.webp");
    expect(drawImage).toHaveBeenCalledWith(expect.anything(),0,0,2400,1600);
    expect(await compressUpload(original)).toBe(original);
    expect(close).toHaveBeenCalledTimes(2);
});

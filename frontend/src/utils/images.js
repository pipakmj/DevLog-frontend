export const DEFAULT_THUMBNAIL = "https://res.cloudinary.com/dewu2ysbn/image/upload/q_auto/f_auto/v1778639810/DevLog_Thumbnail_uzj0x1.png";

export function displayImage(src, width = 1440) {
    // Transform only versioned, unsigned Cloudinary originals. Never rewrite other domains.
    if (typeof src !== "string" || !/^https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\/v\d+\/[^?#]+$/i.test(src)) {
        return src;
    }
    return src.replace("/image/upload/", "/image/upload/c_limit,w_" + width + ",f_auto,q_auto/");
}

// Keep animated files, vector graphics and small images intact. Upload the smaller file only.
export async function compressUpload(file) {
    if (!/^image\/(png|jpeg)$/.test(file.type) || file.size < 512 * 1024 || !globalThis.createImageBitmap) {
        return file;
    }
    let image;
    try {
        image = await createImageBitmap(file);
        const ratio = Math.min(1, 2400 / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * ratio));
        canvas.height = Math.max(1, Math.round(image.height * ratio));
        canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/webp", 0.88));
        if (blob?.type === "image/webp" && blob.size > 0 && blob.size < file.size) {
            return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".webp", { type: blob.type });
        }
    } catch {
        // Browsers without a working bitmap or WebP encoder can still upload the original.
    } finally {
        image?.close();
    }
    return file;
}

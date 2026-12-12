import { compressUpload } from './images';

export const uploadImage = async (imageFile) => {
    const presetName = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;
    const formData = new FormData();
    formData.append('file', await compressUpload(imageFile));
    formData.append('upload_preset', presetName);

    const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
    const url = `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`;

    const response = await fetch(
        url,
        {
            method: 'POST',
            body: formData,
        }
    );
    const data = await response.json();
    if (!response.ok || !data.secure_url) throw new Error("이미지를 업로드하지 못했습니다.");
    return data.secure_url;
};

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';

export const registerFaceEmbeddings = async (images, studentId = null) => {
  try {
    const formData = new FormData();
    images.forEach((buffer, index) => {
      formData.append('images', new Blob([buffer]), `face_${index}.jpg`);
    });
    if (studentId) {
      formData.append('studentId', studentId.toString());
    }

    const response = await fetch(`${AI_SERVICE_URL}/api/face/register`, {
      method: 'POST',
      body: formData,
    });

    const data = await response.json().catch(() => ({}));
    if (response.ok) {
      return data;
    }
    const errorMsg = data.detail || `AI Face Registration error (Status ${response.status})`;
    const error = new Error(errorMsg);
    error.status = response.status;
    throw error;
  } catch (err) {
    if (err.status) {
      throw err;
    }
    console.error('AI Service Registration Error:', err.message);
    throw new Error(`AI Face Registration Service unavailable: ${err.message}. Please ensure AI Service is running.`);
  }
};

export const recognizeFaces = async (videoBuffer, studentEmbeddings) => {
  try {
    const formData = new FormData();
    formData.append('video', new Blob([videoBuffer]), 'attendance.webm');
    formData.append('embeddings', JSON.stringify(studentEmbeddings));

    const response = await fetch(`${AI_SERVICE_URL}/api/face/recognize`, {
      method: 'POST',
      body: formData,
    });

    if (response.ok) {
      return await response.json();
    }
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.detail || `AI Face Recognition service error (Status ${response.status})`);
  } catch (err) {
    console.error('AI Recognition Service Error:', err.message);
    throw new Error(`AI Recognition Service unavailable: ${err.message}. Please ensure AI Service running on ${AI_SERVICE_URL}`);
  }
};

export const refreshAICache = async () => {
  try {
    const response = await fetch(`${AI_SERVICE_URL}/api/face/refresh-cache`, {
      method: 'POST',
    });
    if (response.ok) {
      console.log('AI Service embedding RAM cache refreshed successfully.');
    }
  } catch (err) {
    console.warn('Could not refresh AI service cache:', err.message);
  }
};


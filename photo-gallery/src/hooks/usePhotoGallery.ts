import type { Photo } from '@capacitor/camera';
// Provides the Camera API and the enums used to configure image capture.
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
// Provides core Capacitor utilities, including native file-URI conversion.
import { Capacitor } from '@capacitor/core';
// Provides persistent file reads and writes and the available storage directories.
import { Filesystem, Directory } from '@capacitor/filesystem';
// Provides lightweight key-value storage for saved photo metadata.
import { Preferences } from '@capacitor/preferences';
// Provides Ionic's platform check for separating native and web behavior.
import { isPlatform } from '@ionic/react';
// Provides React state and mount-effect Hooks used by this custom Hook.
import { useState, useEffect } from 'react';

// Defines a custom React Hook that owns photo state and the complete capture/save workflow.
export function usePhotoGallery(): {
  // Returns an async function that the UI calls to capture a new photo.
  addNewToGallery: () => Promise<void>;
  // Returns the current photo list for React to render.
  photos: UserPhoto[];
} {
  // Initializes an empty reactive photo array; updates trigger component re-renders.
  const [photos, setPhotos] = useState<UserPhoto[]>([]);

  // Defines the single Preferences key under which photo metadata is serialized.
  const PHOTO_STORAGE = 'photos';

  // Runs once after the Hook mounts to restore previously saved photo information.
  useEffect(() => {
    // Declares an async inner function because Preferences and Filesystem calls return Promises.
    const loadSaved = async () => {
      // Retrieves the JSON-encoded photo list from persistent key-value storage.
      const { value: photoList } = await Preferences.get({ key: PHOTO_STORAGE });
      // Parses the saved JSON, or defaults to an empty array when no value exists.
      const photosInPreferences = (photoList ? JSON.parse(photoList) : []) as UserPhoto[];

      // Native WebViews can use converted file URIs directly, while web builds need data URIs.
      if (!isPlatform('hybrid')) {
        // Processes each saved photo so it can be reconstructed for an HTML image element.
        for (const photo of photosInPreferences) {
          // Reads the stored file bytes from the app's persistent data directory.
          const file = await Filesystem.readFile({
            path: photo.filepath,
            directory: Directory.Data,
          });
          // Builds an in-memory JPEG data URI from the returned base64 file data.
          photo.webviewPath = `data:image/jpeg;base64,${file.data}`;
        }
      }

      // Stores the restored metadata in React state, updating any component using this Hook.
      setPhotos(photosInPreferences);
    };

    // Starts the asynchronous restore process after the component mounts.
    loadSaved();
  // An empty dependency array makes this effect run only once for each Hook mount.
  }, []);

  // Defines the async operation that captures and adds a photo to the gallery.
  const addNewToGallery = async () => {
    // Calls the device Camera API and waits for the user to complete the capture.
    const capturedPhoto = await Camera.getPhoto({
      // Requests a file URI instead of a large embedded base64 payload.
      resultType: CameraResultType.Uri,
      // Explicitly opens the camera rather than a photo-selection source.
      source: CameraSource.Camera,
      // Requests maximum available capture quality.
      quality: 100,
    });

    // Creates a collision-resistant-enough filename from the capture's epoch timestamp.
    const fileName = new Date().getTime() + '.jpeg';
    // Converts and persists the capture into the platform-specific photo format.
    const savedImageFile = await savePicture(capturedPhoto, fileName);

    // Builds a new array with the newest photo at the beginning.
    const newPhotos = [savedImageFile, ...photos];
    // Updates React state so the photo grid immediately reflects the addition.
    setPhotos(newPhotos);

    // Persists the updated metadata array under the designated Preferences key.
    Preferences.set({ key: PHOTO_STORAGE, value: JSON.stringify(newPhotos) });
  };

  // Saves the captured image data and returns normalized metadata for React and storage.
  const savePicture = async (photo: Photo, fileName: string): Promise<UserPhoto> => {
    // Holds image data as base64 text on web or as native-readable file data on hybrid.
    let base64Data: string | Blob;
    // Selects native file handling when running inside iOS or Android.
    if (isPlatform('hybrid')) {
      // Reads the native capture file identified by the Camera result's path.
      const file = await Filesystem.readFile({
        path: photo.path!,
      });
      // Supplies the read file data to the write operation below.
      base64Data = file.data;
    } else {
      // Converts the browser web URL into base64 data for Filesystem to persist.
      base64Data = await base64FromPath(photo.webPath!);
    }

    // Writes the image bytes to Capacitor's persistent application data directory.
    const savedFile = await Filesystem.writeFile({
      path: fileName,
      data: base64Data,
      directory: Directory.Data,
    });

    // Chooses metadata suited to native WebViews or ordinary browsers.
    if (isPlatform('hybrid')) {
      // Converts the native file URI into a WebView-safe URI and returns it with persistence metadata.
      return {
        filepath: savedFile.uri,
        webviewPath: Capacitor.convertFileSrc(savedFile.uri),
      };
    } else {
      // Stores the relative filename and reuses the browser's existing web URL for display.
      return {
        filepath: fileName,
        webviewPath: photo.webPath,
      };
    }
  };

  // Converts a browser image URL into a base64 data URL asynchronously.
  const base64FromPath = async (path: string): Promise<string> => {
    // Downloads the image resource from the browser URL.
    const response = await fetch(path);
    // Converts the response body into a binary Blob.
    const blob = await response.blob();
    // Wraps FileReader's event callbacks in a Promise for async/await usage.
    return new Promise((resolve, reject) => {
      // Creates the browser FileReader that encodes binary data as base64.
      const reader = new FileReader();
      // Rejects the Promise when file reading fails.
      reader.onerror = reject;
      // Runs once reading completes successfully.
      reader.onload = () => {
        // Confirms that readAsDataURL returned a string before resolving.
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          // Rejects unexpected reader output rather than treating it as valid image data.
          reject('method did not return a string');
        }
      };
      // Starts reading the Blob and encoding it as a base64 data URL.
      reader.readAsDataURL(blob);
    });
  };

  // Exposes only the capture action and reactive photo array to components using the Hook.
  return {
    addNewToGallery,
    photos,
  };
}

// Defines the shape of each photo entry stored in Preferences and React state.
export interface UserPhoto {
  // Identifies the native URI or web-relative filename used to access persisted image data.
  filepath: string;
  // Holds the optional browser/WebView URL used by an HTML img element.
  webviewPath?: string;
}
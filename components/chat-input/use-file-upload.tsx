// /components/chat-input/use-file-upload.ts
// File upload, drag-and-drop, and paste handlers extracted from form-component.tsx

import { useState, useCallback } from 'react';
import { sileo } from 'sileo';
import { all } from 'better-all';
import { getBetterAllOptions } from '@/lib/better-all';
import { X, Upload, FileText, AlertCircle } from 'lucide-react';
import { models } from '@/ai/models';
import { MAX_FILES, getMaxSizeForFile } from '@/components/chat-input/attachment-preview';
import { DOCUMENT_MIME_TYPES, getFileMediaType } from '@/components/chat-input/utils';
import type { Attachment } from '@/components/chat-input/types';
import { finalizeDocumentUpload } from '@/lib/finalize-document-upload';
import type React from 'react';

export interface UseFileUploadParams {
  attachments: Array<Attachment>;
  setAttachments: React.Dispatch<React.SetStateAction<Array<Attachment>>>;
  selectedModel: string;
  setSelectedModel: (value: string) => void;
}

export function useFileUpload({ attachments, setAttachments, selectedModel, setSelectedModel }: UseFileUploadParams) {
  const [isDragging, setIsDragging] = useState(false);
  const [uploadQueue, setUploadQueue] = useState<Array<string>>([]);

  const uploadFile = useCallback(async (file: File): Promise<Attachment> => {
    try {
      const mediaType = getFileMediaType(file);

      // Step 1: Get presigned URL from our API
      const presignResponse = await fetch('/api/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          filename: file.name,
          contentType: mediaType,
          size: file.size,
        }),
      });

      if (!presignResponse.ok) {
        const errorText = await presignResponse.text();
        console.error('Failed to get presigned URL:', presignResponse.status, errorText);
        throw new Error(`Failed to get upload URL: ${presignResponse.status} ${errorText}`);
      }

      const { presignedUrl, url, key, authenticated } = await presignResponse.json();

      // Step 2: Upload directly to R2 using presigned URL
      const uploadResponse = await fetch(presignedUrl, {
        method: 'PUT',
        body: file,
        headers: {
          'Content-Type': mediaType,
        },
      });

      if (!uploadResponse.ok) {
        console.error('Direct upload failed:', uploadResponse.status);
        throw new Error(`Failed to upload file: ${uploadResponse.status}`);
      }

      const fileId = await finalizeDocumentUpload({
        authenticated,
        key,
        url,
        filename: file.name,
        contentType: mediaType,
        size: file.size,
      });

      return {
        name: file.name,
        contentType: mediaType,
        url,
        size: file.size,
        fileId,
      };
    } catch (error) {
      console.error('Error uploading file:', error);
      sileo.error({
        title: `Failed to upload ${file.name}`,
        description: error instanceof Error ? error.message : 'Unknown error',
        icon: <X className="h-4 w-4" />,
      });
      throw error;
    }
  }, []);

  const handleFileChange = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(event.target.files || []);
      if (files.length === 0) {
        return;
      }

      const imageFiles: File[] = [];
      const pdfFiles: File[] = [];
      const documentFiles: File[] = []; // CSV, DOCX, XLSX for file_query_search
      const unsupportedFiles: File[] = [];
      const oversizedFiles: File[] = [];

      // Supported document types for file_query_search tool
      const documentMimeTypes = DOCUMENT_MIME_TYPES as readonly string[];

      files.forEach((file) => {
        const mediaType = getFileMediaType(file);

        if (file.size > getMaxSizeForFile(file)) {
          oversizedFiles.push(file);
          return;
        }

        if (mediaType.startsWith('image/')) {
          imageFiles.push(file);
        } else if (mediaType === 'application/pdf') {
          pdfFiles.push(file);
        } else if (documentMimeTypes.includes(mediaType)) {
          documentFiles.push(file);
        } else {
          unsupportedFiles.push(file);
        }
      });

      if (unsupportedFiles.length > 0) {
        sileo.error({
          title: `Some files are not supported`,
          description: unsupportedFiles.map((f) => f.name).join(', '),
          icon: <FileText className="h-4 w-4" />,
        });
      }

      if (imageFiles.length === 0 && pdfFiles.length === 0 && documentFiles.length === 0) {
        event.target.value = '';
        return;
      }

      // PDFs are always processed via file_query_search tool (works with any model)
      // No need to switch models - PDF content is extracted and searched via the tool
      let validFiles: File[] = [...imageFiles, ...documentFiles, ...pdfFiles];

      const totalAttachments = attachments.length + validFiles.length;
      if (totalAttachments > MAX_FILES) {
        sileo.error({ title: `You can only attach up to ${MAX_FILES} files.` });
        event.target.value = '';
        return;
      }

      if (validFiles.length === 0) {
        console.error('No valid files to upload');
        event.target.value = '';
        return;
      }

      const currentModelData = models.find((model) => model.value === selectedModel);
      if (!currentModelData?.vision && imageFiles.length > 0) {
        setSelectedModel(models.find((model) => model.vision)?.value || selectedModel);
      }

      setUploadQueue(validFiles.map((file) => file.name));

      try {
        const uploadedAttachments: Attachment[] = [];
        for (const file of validFiles) {
          try {
            const attachment = await uploadFile(file);
            uploadedAttachments.push(attachment);
          } catch (err) {
            console.error(`Failed to upload ${file.name}:`, err);
          }
        }

        if (uploadedAttachments.length > 0) {
          setAttachments((currentAttachments) => [...currentAttachments, ...uploadedAttachments]);

          sileo.success({
            title: `${uploadedAttachments.length} file${uploadedAttachments.length > 1 ? 's' : ''} uploaded successfully`,
            description: 'Your files are ready to use',
            icon: <Upload className="h-4 w-4" />,
          });
        } else {
          sileo.error({
            title: 'No files were successfully uploaded',
            description: 'Please check your files and try again',
            icon: <X className="h-4 w-4" />,
          });
        }
      } catch (error) {
        console.error('Error uploading files!', error);
        sileo.error({
          title: 'Failed to upload one or more files',
          description: 'Please try again',
          icon: <X className="h-4 w-4" />,
        });
      } finally {
        setUploadQueue([]);
        event.target.value = '';
      }
    },
    [attachments.length, setAttachments, selectedModel, setSelectedModel, uploadFile],
  );

  const removeAttachment = useCallback(
    async (index: number) => {
      // Get the attachment to delete
      const attachmentToDelete = attachments[index];

      // Delete from R2 storage if it's an uploaded file (has mplx/ in the path)
      if (attachmentToDelete?.url && attachmentToDelete.url.includes('/scira/')) {
        try {
          await fetch('/api/upload', {
            method: 'DELETE',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ url: attachmentToDelete.url }),
          });
        } catch (error) {
          console.error('Failed to delete file from storage:', error);
          // Continue with local removal even if API call fails
        }
      }

      // Remove from state
      setAttachments((prev) => prev.filter((_, i) => i !== index));
    },
    [attachments, setAttachments],
  );

  const handleDragOver = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (attachments.length >= MAX_FILES) return;

      if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
        const hasFile = Array.from(e.dataTransfer.items).some((item) => item.kind === 'file');
        if (hasFile) {
          setIsDragging(true);
        }
      }
    },
    [attachments.length],
  );

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }, []);

  const getFirstVisionModel = useCallback(() => {
    return models.find((model) => model.vision)?.value || selectedModel;
  }, [selectedModel]);

  const handleDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);

      const allFiles = Array.from(e.dataTransfer.files);

      if (allFiles.length === 0) {
        sileo.error({ title: 'No files detected in drop' });
        return;
      }

      sileo.info({ title: `Detected ${allFiles.length} dropped files` });

      const imageFiles: File[] = [];
      const pdfFiles: File[] = [];
      const documentFiles: File[] = []; // CSV, DOCX, XLSX for file_query_search
      const unsupportedFiles: File[] = [];
      const oversizedFiles: File[] = [];

      // Supported document types for file_query_search tool
      const documentMimeTypes = DOCUMENT_MIME_TYPES as readonly string[];

      allFiles.forEach((file) => {
        const mediaType = getFileMediaType(file);

        if (file.size > getMaxSizeForFile(file)) {
          oversizedFiles.push(file);
          return;
        }

        if (mediaType.startsWith('image/')) {
          imageFiles.push(file);
        } else if (mediaType === 'application/pdf') {
          pdfFiles.push(file);
        } else if (documentMimeTypes.includes(mediaType)) {
          documentFiles.push(file);
        } else {
          unsupportedFiles.push(file);
        }
      });

      if (unsupportedFiles.length > 0) {
        sileo.error({ title: `Some files not supported: ${unsupportedFiles.map((f) => f.name).join(', ')}` });
      }

      if (oversizedFiles.length > 0) {
        sileo.error({ title: `Some files exceed the 5MB limit: ${oversizedFiles.map((f) => f.name).join(', ')}` });
      }

      if (imageFiles.length === 0 && pdfFiles.length === 0 && documentFiles.length === 0) {
        sileo.error({
          title: 'Unsupported file type',
          description: 'Only image, PDF, and document files (CSV, DOCX, XLSX) are supported',
          icon: <FileText className="h-4 w-4" />,
        });
        return;
      }

      // PDFs are always processed via file_query_search tool (works with any model)
      // No need to switch models - PDF content is extracted and searched via the tool
      let validFiles: File[] = [...imageFiles, ...documentFiles, ...pdfFiles];

      const totalAttachments = attachments.length + validFiles.length;
      if (totalAttachments > MAX_FILES) {
        sileo.error({ title: `You can only attach up to ${MAX_FILES} files.` });
        return;
      }

      if (validFiles.length === 0) {
        console.error('No valid files to upload after filtering');
        sileo.error({ title: 'No valid files to upload' });
        return;
      }

      // Only switch to vision model if there are images (not for document-only uploads)
      const currentModelData = models.find((m) => m.value === selectedModel);
      if (!currentModelData?.vision && imageFiles.length > 0) {
        const visionModel = getFirstVisionModel();
        setSelectedModel(visionModel);
      }

      setUploadQueue(validFiles.map((file) => file.name));
      sileo.info({ title: `Starting upload of ${validFiles.length} files...` });

      setTimeout(async () => {
        try {
          const uploadedAttachments: Attachment[] = [];
          for (const file of validFiles) {
            try {
              const attachment = await uploadFile(file);
              uploadedAttachments.push(attachment);
            } catch (err) {
              console.error(`Failed to upload ${file.name}:`, err);
            }
          }

          if (uploadedAttachments.length > 0) {
            setAttachments((currentAttachments) => [...currentAttachments, ...uploadedAttachments]);

            sileo.success({
              title: `${uploadedAttachments.length} file${uploadedAttachments.length > 1 ? 's' : ''} uploaded successfully`,
            });
          } else {
            sileo.error({ title: 'No files were successfully uploaded' });
          }
        } catch (error) {
          console.error('Error during file upload:', error);
          sileo.error({ title: 'Upload failed. Please check console for details.' });
        } finally {
          setUploadQueue([]);
        }
      }, 100);
    },
    [attachments.length, setAttachments, uploadFile, selectedModel, setSelectedModel, getFirstVisionModel],
  );

  const handlePaste = useCallback(
    async (e: React.ClipboardEvent) => {
      const items = Array.from(e.clipboardData.items);
      const imageItems = items.filter((item) => item.type.startsWith('image/'));

      if (imageItems.length === 0) return;

      e.preventDefault();

      const totalAttachments = attachments.length + imageItems.length;
      if (totalAttachments > MAX_FILES) {
        sileo.error({ title: `You can only attach up to ${MAX_FILES} files.` });
        return;
      }

      const files = imageItems.map((item) => item.getAsFile()).filter(Boolean) as File[];
      const oversizedFiles = files.filter((file) => file.size > getMaxSizeForFile(file));

      if (oversizedFiles.length > 0) {
        sileo.error({
          title: 'Some files exceed the size limit',
          description: oversizedFiles.map((f) => f.name || 'unnamed').join(', '),
          icon: <AlertCircle className="h-4 w-4" />,
        });

        const validFiles = files.filter((file) => file.size <= getMaxSizeForFile(file));
        if (validFiles.length === 0) return;
      }

      const currentModel = models.find((m) => m.value === selectedModel);
      if (!currentModel?.vision) {
        const visionModel = getFirstVisionModel();
        setSelectedModel(visionModel);
      }

      const filesToUpload =
        oversizedFiles.length > 0 ? files.filter((file) => file.size <= getMaxSizeForFile(file)) : files;

      setUploadQueue(filesToUpload.map((file, i) => file.name || `Pasted Image ${i + 1}`));

      try {
        const uploadMap = await all(
          Object.fromEntries(filesToUpload.map((file, index) => [`file:${index}`, async () => uploadFile(file)])),
          getBetterAllOptions(),
        );
        const uploadedAttachments = filesToUpload.map((_, index) => uploadMap[`file:${index}`]);

        setAttachments((currentAttachments) => [...currentAttachments, ...uploadedAttachments]);

        sileo.success({ title: 'Image pasted successfully' });
      } catch (error) {
        console.error('Error uploading pasted files!', error);
        sileo.error({ title: 'Failed to upload pasted image. Please try again.' });
      } finally {
        setUploadQueue([]);
      }
    },
    [attachments.length, setAttachments, uploadFile, selectedModel, setSelectedModel, getFirstVisionModel],
  );

  return {
    isDragging,
    uploadQueue,
    handleFileChange,
    removeAttachment,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handlePaste,
  };
}

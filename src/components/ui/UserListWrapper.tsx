'use client';

import { useState, useCallback } from 'react';
import { User } from '@/types/models'; // Make sure this path is correct
import UserList from '@/components/admin/UserList';
import QRCode from 'qrcode';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { FaDownload, FaSpinner } from 'react-icons/fa';
import { BRAND } from '@/lib/brand';
import { useToast } from '@/components/ui/ToastProvider';

interface UserListWrapperProps {
  initialUsers: User[];
  currentUserId: string;
}

export default function UserListWrapper({ initialUsers, currentUserId }: UserListWrapperProps) {
  const [users, setUsers] = useState<User[]>(initialUsers);
  const { showToast } = useToast();
  const [isRefreshing, setIsRefreshing] = useState(false);

  // --- New State for ZIP Download ---
  const [isZipping, setIsZipping] = useState(false);

  // --- New QR Generation Logic ---
  const generateQRCodeDataUrl = useCallback(async (url: string) => {
    try {
      const dataUrl = await QRCode.toDataURL(url, {
        width: 300,
        margin: 2,
        color: {
          dark: BRAND.primaryDeep,
          light: '#FFFFFF'
        },
        errorCorrectionLevel: 'M'
      });
      return dataUrl;
    } catch (error) {
      console.error('Error generating QR code:', error);
      return null;
    }
  }, []); // Empty dependency array, this function is stable

  // --- New ZIP Download Logic ---
  const downloadAllQRs = async () => {
    setIsZipping(true);
    try {
      const zip = new JSZip();

      const qrPromises = users.map(async (user) => {
        // Use the full URL for the QR code
        const url = `${window.location.origin}/qr/${user.clerkId}`;
        const dataUrl = await generateQRCodeDataUrl(url);

        if (dataUrl) {
          const base64Data = dataUrl.split(',')[1];
          const safeName = (user.firstName || user.lastName)
            ? `${user.firstName || ''}_${user.lastName || ''}`.replace(/\s+/g, '_')
            : user._id;
          const filename = `MIMESISS_QR_${safeName}.png`;

          zip.file(filename, base64Data, { base64: true });
        }
      });

      await Promise.all(qrPromises);

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      saveAs(zipBlob, 'MIMESISS_QR_Utilizatori.zip');

    } catch (error) {
      console.error('Error creating ZIP file:', error);
      showToast('Arhiva cu coduri QR nu a putut fi generată. Încearcă din nou.', 'error');
    } finally {
      setIsZipping(false);
    }
  };

  // --- Existing Refresh Logic ---
  const handleRefresh = useCallback(async () => {
    try {
      setIsRefreshing(true);
      const response = await fetch('/api/admin/users');
      if (!response.ok) {
        throw new Error('Failed to fetch users');
      }
      const updatedUsers = await response.json();
      setUsers(updatedUsers);
    } catch (error) {
      console.error('Error refreshing users:', error);
      showToast('Lista nu s-a putut actualiza. Reîncarcă pagina.', 'error');
    } finally {
      setIsRefreshing(false);
    }
  }, [showToast]);

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Utilizatori</h1>
          <p className="mt-1 text-sm text-muted-foreground">Roluri, prezență și coduri QR pentru fiecare cont.</p>
        </div>
        <button
          type="button"
          className="btn-secondary w-full sm:w-auto"
          onClick={downloadAllQRs}
          disabled={isZipping}
          aria-busy={isZipping}
        >
          {isZipping ? (
            <FaSpinner aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" />
          ) : (
            <FaDownload aria-hidden="true" className="h-4 w-4" />
          )}
          {isZipping ? 'Se generează arhiva…' : 'Descarcă toate codurile QR'}
        </button>
      </header>

      <div className="relative" aria-busy={isRefreshing}>
        {isRefreshing && (
          <div className="absolute inset-0 z-10 flex items-start justify-center bg-background/60 pt-24">
            <p role="status" className="flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 text-sm text-muted-foreground shadow-sm">
              <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />
              Se actualizează…
            </p>
          </div>
        )}
        <UserList
          users={users}
          currentUserId={currentUserId}
          onRefresh={handleRefresh}
        />
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, FileText, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  deletePropertyDocument,
  getAgentProperties,
  submitPropertyDocuments,
  uploadPropertyDocument,
  type AgentPropertiesResponse,
  type PropertyDocumentKind,
} from '../lib/api';
import {
  PROPERTY_DOCUMENT_SECTIONS,
  propertyDocumentKindLabel,
  propertyStatusLabel,
  verificationStatusLabel,
} from '../lib/realEstate';
import { fileMimeType, readFileAsDataUrl, validateUploadFile } from '../lib/upload';
import { formatDate, formatNaira } from '../lib/format';

export function AgentPropertyUpload() {
  const { user } = useAuth();
  const { propertyId = '' } = useParams();
  const [data, setData] = useState<AgentPropertiesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState('');
  const [message, setMessage] = useState('');

  async function load(showError = true) {
    try {
      const next = await getAgentProperties();
      setData(next);
    } catch (caught) {
      if (showError) {
        setActionError(caught instanceof Error ? caught.message : 'Could not load this property.');
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (user?.role === 'agent') void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.role]);

  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'agent') return <Navigate to="/" replace />;
  if (loading) {
    return (
      <div className="page-narrow container">
        <div className="empty-state">
          <h2>Loading your property…</h2>
        </div>
      </div>
    );
  }

  const property = data?.properties.find((item) => item.id === propertyId);

  if (!property) {
    return (
      <div className="page-narrow container">
        <div className="empty-state">
          <h2>Property not found.</h2>
          <p>This listing is not in your agent account.</p>
          <Link to="/agent" className="btn btn-primary">
            Back to agent dashboard
          </Link>
        </div>
      </div>
    );
  }

  const documents = property.documents || [];
  const canUpload =
    property.feeStatus === 'paid' &&
    property.status === 'pending_review' &&
    property.verificationStatus === 'awaiting_documents';
  const submitted =
    property.verificationStatus === 'submitted' || property.verificationStatus === 'verified';
  const missingSections = PROPERTY_DOCUMENT_SECTIONS.filter(
    (section) => !documents.some((doc) => doc.kind === section.kind),
  );

  async function handleFiles(kind: PropertyDocumentKind, files: FileList | null, maxFiles: number) {
    if (!files || files.length === 0 || !property) return;
    setActionError('');
    setMessage('');
    const existing = documents.filter((doc) => doc.kind === kind).length;
    if (existing + files.length > maxFiles) {
      setActionError(`You can upload up to ${maxFiles} files in this section.`);
      return;
    }
    const allowPdf = kind !== 'property_photo';
    setBusyKey(kind);
    try {
      let latest = data;
      for (const file of Array.from(files)) {
        const invalid = validateUploadFile(file, allowPdf);
        if (invalid) throw new Error(`${file.name}: ${invalid}`);
        const dataUrl = await readFileAsDataUrl(file);
        const response = await uploadPropertyDocument(property.id, {
          kind,
          fileName: file.name,
          mimeType: fileMimeType(file),
          dataBase64: dataUrl,
        });
        if (latest) {
          latest = {
            ...latest,
            properties: latest.properties.map((item) =>
              item.id === property.id ? response.property : item,
            ),
          };
          setData(latest);
        }
      }
      setMessage('Files uploaded. Submit all sections when they are complete.');
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not upload this file.');
      await load(false);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRemove(docId: number) {
    if (!property) return;
    setActionError('');
    setMessage('');
    setBusyKey(`delete-${docId}`);
    try {
      const response = await deletePropertyDocument(property.id, docId);
      setData((current) =>
        current
          ? {
              ...current,
              properties: current.properties.map((item) =>
                item.id === property.id ? response.property : item,
              ),
            }
          : current,
      );
      setMessage('File removed.');
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not remove this file.');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSubmit() {
    if (!property) return;
    setActionError('');
    setMessage('');
    setSubmitting(true);
    try {
      const response = await submitPropertyDocuments(property.id);
      setData((current) =>
        current
          ? {
              ...current,
              properties: current.properties.map((item) =>
                item.id === property.id ? response.property : item,
              ),
            }
          : current,
      );
      setMessage('Documents submitted. FASTFAST will check them before the listing goes live.');
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not submit documents.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="page-narrow container property-upload-page">
      <Link to="/agent" className="back-link">
        <ArrowLeft size={16} aria-hidden="true" /> Back to agent dashboard
      </Link>

      <div className="page-head">
        <span className="eyebrow">Secure property verification</span>
        <h1>Upload pictures and proof.</h1>
        <p>
          {property.title} · {property.area}, {property.cityName} · {formatNaira(property.price)}
        </p>
      </div>

      {actionError && <div className="form-error">{actionError}</div>}
      {message && <div className="form-success">{message}</div>}

      <div className="dash-card">
        <div className="dash-card-body">
          <div className="dash-meta">
            <span>Listing: {property.id}</span>
            <span>Status: {propertyStatusLabel(property.status)}</span>
            <span>
              Service fee: {formatNaira(property.feeAmount ?? 0)} ·{' '}
              {property.feeStatus === 'paid' ? 'Confirmed' : 'Not confirmed yet'}
            </span>
            {property.verificationStatus && (
              <span>Verification: {verificationStatusLabel(property.verificationStatus)}</span>
            )}
          </div>
        </div>
      </div>

      {property.feeStatus !== 'paid' && (
        <div className="proof-notice">
          <strong>Confirm the ₦150,000 service fee first.</strong>
          <p>
            This upload page opens after FASTFAST confirms your service fee. Pay to FASTFAST OPAY ·
            7048114243, then send your payment proof to 07048114243, 08146213519 or
            davipaulwins@gmail.com.
          </p>
          <Link to="/agent" className="btn btn-primary">
            Go to my dashboard
          </Link>
        </div>
      )}

      {property.feeStatus === 'paid' && property.status !== 'pending_review' && !submitted && (
        <div className="proof-notice">
          <strong>{propertyStatusLabel(property.status)}</strong>
          {property.reviewNote ? (
            <p>Review note: {property.reviewNote}</p>
          ) : (
            <p>This listing is not open for document uploads now.</p>
          )}
          <Link to="/agent" className="btn btn-primary">
            Go to my dashboard
          </Link>
        </div>
      )}

      {submitted && (
        <div className="form-success">
          <strong>
            {property.verificationStatus === 'verified'
              ? 'FASTFAST verified your documents.'
              : 'Your documents are with FASTFAST for review.'}
          </strong>
          <p>
            {property.documentsSubmittedAt
              ? `Submitted on ${formatDate(property.documentsSubmittedAt)}.`
              : ''}{' '}
            FASTFAST checks every file before the listing goes live.
          </p>
        </div>
      )}

      {canUpload && (
        <>
          <div className="proof-notice">
            <strong>All four sections are required.</strong>
            <p>
              Upload clear pictures, proof of ownership, your own government ID and proof of your
              real estate business. Bad or fake proof is rejected. Do not upload another person's
              documents. Your files are private and only you and FASTFAST admin can see them.
            </p>
            <p>
              Each file must be 2 MB or less. You can remove a file before you submit.
            </p>
          </div>

          <div className="upload-progress">
            {PROPERTY_DOCUMENT_SECTIONS.map((section) => {
              const count = documents.filter((doc) => doc.kind === section.kind).length;
              return (
                <span
                  key={section.kind}
                  className={`upload-progress-item ${count > 0 ? 'is-done' : ''}`}
                >
                  {count > 0 ? (
                    <CheckCircle2 size={15} aria-hidden="true" />
                  ) : (
                    <FileText size={15} aria-hidden="true" />
                  )}
                  {section.title}: {count > 0 ? `${count} uploaded` : 'required'}
                </span>
              );
            })}
          </div>

          {PROPERTY_DOCUMENT_SECTIONS.map((section) => {
            const docs = documents.filter((doc) => doc.kind === section.kind);
            const full = docs.length >= section.maxFiles;
            return (
              <section className="dash-card upload-section" key={section.kind}>
                <div className="dash-card-head">
                  <div className="order-card-id">
                    <span className="order-id">{section.title}</span>
                    <span className="order-date">
                      {docs.length}/{section.maxFiles} files · Required
                    </span>
                  </div>
                  <span className={`status-pill ${docs.length > 0 ? 'status-done' : 'status-pending'}`}>
                    {docs.length > 0 ? 'Added' : 'Missing'}
                  </span>
                </div>
                <div className="dash-card-body">
                  <p className="form-note">{section.hint}</p>
                  <label className="btn btn-ghost upload-label">
                    <Upload size={16} aria-hidden="true" />
                    {busyKey === section.kind ? 'Uploading…' : 'Choose files'}
                    <input
                      type="file"
                      multiple
                      accept={section.accept}
                      disabled={full || busyKey !== null || submitting}
                      onChange={(event) => {
                        const files = event.target.files;
                        void handleFiles(section.kind, files, section.maxFiles);
                        event.target.value = '';
                      }}
                    />
                  </label>
                  {docs.length > 0 && (
                    <div className="upload-list">
                      {docs.map((doc) => (
                        <div className="upload-item" key={doc.id}>
                          {doc.kind === 'property_photo' && doc.mimeType.startsWith('image/') ? (
                            <img
                              className="upload-thumb"
                              src={`/api/properties/${encodeURIComponent(property.id)}/photos/${doc.id}`}
                              alt={doc.fileName}
                            />
                          ) : (
                            <span className="upload-thumb upload-thumb-doc">
                              <FileText size={20} aria-hidden="true" />
                            </span>
                          )}
                          <div className="upload-item-info">
                            <strong>{doc.fileName}</strong>
                            <span>
                              {propertyDocumentKindLabel(doc.kind)} ·{' '}
                              {Math.max(1, Math.round(doc.sizeBytes / 1024))} KB
                            </span>
                          </div>
                          <button
                            type="button"
                            className="btn btn-ghost btn-small"
                            disabled={busyKey !== null || submitting}
                            onClick={() => void handleRemove(doc.id)}
                          >
                            <Trash2 size={14} aria-hidden="true" /> Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            );
          })}

          {missingSections.length > 0 && (
            <p className="form-note">
              Still needed: {missingSections.map((section) => section.title).join(', ')}.
            </p>
          )}

          <button
            type="button"
            className="btn btn-primary btn-block"
            disabled={submitting || busyKey !== null || missingSections.length > 0}
            onClick={() => void handleSubmit()}
          >
            <ShieldCheck size={17} aria-hidden="true" />
            {submitting ? 'Submitting…' : 'Submit for FASTFAST review'}
          </button>
        </>
      )}

      {!canUpload && !submitted && documents.length > 0 && (
        <section className="dash-card">
          <div className="dash-card-head">
            <div className="order-card-id">
              <span className="order-id">Uploaded files</span>
              <span className="order-date">{documents.length} file(s)</span>
            </div>
          </div>
          <div className="dash-card-body">
            <div className="upload-list">
              {documents.map((doc) => (
                <div className="upload-item" key={doc.id}>
                  <span className="upload-thumb upload-thumb-doc">
                    <FileText size={20} aria-hidden="true" />
                  </span>
                  <div className="upload-item-info">
                    <strong>{doc.fileName}</strong>
                    <span>{propertyDocumentKindLabel(doc.kind)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

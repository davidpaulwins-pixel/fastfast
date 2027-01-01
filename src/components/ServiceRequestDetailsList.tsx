import type { ServiceRequest } from '../lib/api';
import { formatNaira } from '../lib/format';
import { formatRequestTime } from '../lib/services';

export function ServiceRequestDetailsList({ request }: { request: ServiceRequest }) {
  const d = request.details;
  const rows: [string, string][] = [];

  if (d.service) rows.push(['Service', d.service]);
  if (d.vehicle) rows.push(['Vehicle', d.vehicle]);
  if (d.problem) rows.push(['Problem', d.problem]);
  if (d.problemDetails) rows.push(['Problem details', d.problemDetails]);
  if (d.list) rows.push(['Grocery list', d.list]);
  if (d.budget !== null && d.budget !== undefined) rows.push(['Budget', formatNaira(d.budget)]);
  if (d.address) {
    const label =
      request.serviceType === 'groceries'
        ? 'Delivery address'
        : request.serviceType === 'car_wash'
          ? 'Car location'
          : 'Address';
    rows.push([label, d.address]);
  }
  if (d.location) rows.push(['Location', d.location]);
  if (d.time) rows.push(['Time', formatRequestTime(d.time)]);
  if (d.notes) rows.push(['Note', d.notes]);

  if (rows.length === 0) return null;

  return (
    <dl className="request-details">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

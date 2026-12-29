import type { ApiOrder, OrderStatus } from './api';

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending_payment: 'Awaiting payment',
  awaiting_vendor: 'Order confirmed',
  preparing: 'Store is preparing',
  ready_for_pickup: 'Ready for pickup',
  rider_assigned: 'Rider assigned',
  picked_up: 'Picked up',
  on_the_way: 'On the way',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export function orderStatusLabel(status: OrderStatus): string {
  return ORDER_STATUS_LABELS[status] ?? status;
}

export interface TrackingStep {
  title: string;
  desc: string;
}

export interface TrackingView {
  steps: TrackingStep[];
  currentIndex: number;
  isDelivered: boolean;
  isAwaitingPayment: boolean;
  label: string;
}

export function buildTracking(order: ApiOrder): TrackingView {
  const isDelivered = order.status === 'delivered';
  const isAwaitingPayment = order.status === 'pending_payment';
  const riderName = order.rider?.name ?? 'Your rider';
  const label = orderStatusLabel(order.status);

  if (order.hasProducts) {
    const drop = order.customer.landmark || order.customer.address || order.customer.area || 'your address';
    const steps: TrackingStep[] = [
      { title: 'Order confirmed', desc: 'We sent your order to the store.' },
      { title: 'Store is preparing', desc: 'Your items are being packed.' },
      { title: 'Rider picked up', desc: `${riderName} has your order.` },
      { title: 'On the way', desc: `Heading to ${drop}.` },
      { title: 'Delivered', desc: 'Your order has arrived. Enjoy!' },
    ];

    let currentIndex = -1;
    if (order.status === 'awaiting_vendor') {
      currentIndex = 1;
      steps[1].desc = 'Waiting for the store to start packing your items.';
    } else if (order.status === 'preparing') {
      currentIndex = 1;
    } else if (order.status === 'ready_for_pickup') {
      currentIndex = 2;
      steps[2] = {
        title: 'Finding a rider',
        desc: 'All stores are ready. A nearby rider will accept your order soon.',
      };
    } else if (order.status === 'rider_assigned') {
      currentIndex = 2;
      steps[2] = {
        title: 'Rider on the way to pickup',
        desc: `${riderName} is heading to the store.`,
      };
    } else if (order.status === 'picked_up') {
      currentIndex = 2;
      steps[2].desc = `${riderName} has your order and will head to the drop-off soon.`;
    } else if (order.status === 'on_the_way') {
      currentIndex = 3;
    } else if (order.status === 'delivered') {
      currentIndex = 4;
    }

    return { steps, currentIndex, isDelivered, isAwaitingPayment, label };
  }

  const firstShipment = order.lines.find((line) => line.kind === 'shipment')?.shipment;
  const drop = firstShipment?.dropoffAddress ?? 'the drop-off point';
  const steps: TrackingStep[] = [
    { title: 'Order confirmed', desc: 'Your courier job is booked.' },
    { title: 'Rider assigned', desc: `${riderName} is heading to the pickup address.` },
    { title: 'Parcel picked up', desc: `${riderName} has your parcel.` },
    { title: 'On the way', desc: `Heading to ${drop}.` },
    { title: 'Delivered', desc: 'Your parcel has arrived.' },
  ];

  let currentIndex = -1;
  if (order.status === 'ready_for_pickup') {
    currentIndex = 1;
    steps[1] = {
      title: 'Finding a rider',
      desc: 'Looking for a nearby rider to accept your courier job.',
    };
  } else if (order.status === 'rider_assigned') {
    currentIndex = 1;
  } else if (order.status === 'picked_up') {
    currentIndex = 2;
    steps[2].desc = `${riderName} has your parcel and will start the trip soon.`;
  } else if (order.status === 'on_the_way') {
    currentIndex = 3;
  } else if (order.status === 'delivered') {
    currentIndex = 4;
  }

  return { steps, currentIndex, isDelivered, isAwaitingPayment, label };
}

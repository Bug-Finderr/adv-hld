// One entry per class in the course, in schedule order. `held` is false until a recording exists.
export const lectures = [
  { n: 1, date: '30 Oct', slug: '01-network-fundamentals', title: 'Network fundamentals', held: true },
  { n: 2, date: '5 Nov', slug: '02-application-layer', title: 'Application layer protocols', held: true },
  { n: 3, date: '19 Nov', slug: '03-hld-fundamentals-1', title: 'HLD fundamentals I', held: true, noRecording: true }, // cancelled class
  { n: 4, date: '2 Dec', slug: '04-hld-fundamentals-2', title: 'WebRTC, scaling and consistent hashing', held: true },
  { n: 5, date: '3 Dec', slug: '05-caching-sharding', title: 'Caching and sharding', held: true },
  { n: 6, date: '10 Dec', slug: '06-hld-fundamentals-3', title: 'Replication, CAP and quorums', held: true },
  { n: 7, date: '11 Dec', slug: '07-case-study', title: 'Case study: video streaming', held: true },
  { n: 8, date: '15 Dec', slug: '08-load-balancing', title: 'Load balancing', held: false },
  { n: 9, date: '17 Dec', slug: '09-sharding-distributed-transactions', title: 'Sharding and distributed transactions', held: false },
  { n: 10, date: '19 Dec', slug: '10-distributed-consensus', title: 'Distributed consensus', held: false },
  { n: 11, date: '22 Dec', slug: '11-large-scale-data-1', title: 'Large-scale data processing I', held: false },
  { n: 12, date: '24 Dec', slug: '12-large-scale-data-2', title: 'Large-scale data processing II', held: false },
  { n: 13, date: '5 Jan', slug: '13-microservices-1', title: 'Microservices I', held: false },
].map((l) => ({ ...l, link: `/sessions/${l.slug}` }))

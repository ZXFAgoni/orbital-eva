export const flightStateWidth=tether=>21+tether.points.length*6+tether.lambdas.length;
export function writeFlight(body,tether,data){let i=0;
  for(const value of [body.position,body.velocity,body.rotation,body.angularVelocity,body.lastForce]){value.toArray(data,i);i+=value.isQuaternion?4:3;}
  data[i++]=body.fuel;data[i++]=tether.tension;
  data[i++]=+tether.attached;data[i++]=+tether.enabled;data[i++]=tether.detachedAt;
  for(const points of [tether.points,tether.previous])for(const point of points){point.toArray(data,i);i+=3;}data.set(tether.lambdas,i);
}
export function readFlight(body,tether,data){let i=0;
  for(const value of [body.position,body.velocity,body.rotation,body.angularVelocity,body.lastForce]){value.fromArray(data,i);i+=value.isQuaternion?4:3;}
  body.fuel=data[i++];tether.tension=data[i++];
  tether.attached=!!data[i++];tether.enabled=!!data[i++];tether.detachedAt=data[i++];
  for(const points of [tether.points,tether.previous])for(const point of points){point.fromArray(data,i);i+=3;}tether.lambdas.set(data.subarray(i));
}

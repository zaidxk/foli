#import <Cocoa/Cocoa.h>
#import <node_api.h>

// Run only in Electron's main process. Never dereference a renderer-supplied address.
static napi_value surface(napi_env env,napi_callback_info info){
 size_t n=4; napi_value args[4],result; napi_get_cb_info(env,info,&n,args,NULL,NULL);
 bool ok=false,glass=false,frost=false;
 double opacity=1;
 void *bytes=NULL; size_t len=0;
 if([NSThread isMainThread] && n>=3 &&
    (n==3 || (napi_get_value_double(env,args[3],&opacity)==napi_ok && opacity>=0 && opacity<=1)) &&
    napi_get_buffer_info(env,args[0],&bytes,&len)==napi_ok && len==sizeof(void*) &&
    napi_get_value_bool(env,args[1],&glass)==napi_ok && napi_get_value_bool(env,args[2],&frost)==napi_ok){
  void *handle; memcpy(&handle,bytes,len);
  for(NSWindow *w in NSApp.windows){
   NSView *v=w.contentView;
   if((__bridge void*)v!=handle)continue;
   NSVisualEffectView *effect=nil;
   for(NSView *child in v.subviews)if([child.identifier isEqualToString:@"foli.material"] && [child isKindOfClass:NSVisualEffectView.class])effect=(NSVisualEffectView*)child;
   if(glass && frost && !effect){
    effect=[[NSVisualEffectView alloc]initWithFrame:v.bounds];
    effect.identifier=@"foli.material";
    effect.autoresizingMask=NSViewWidthSizable|NSViewHeightSizable;
    effect.blendingMode=NSVisualEffectBlendingModeBehindWindow;
    effect.material=NSVisualEffectMaterialPopover;
    effect.state=NSVisualEffectStateActive;
    [v addSubview:effect positioned:NSWindowBelow relativeTo:nil];
   }
   if(!glass || !frost)[effect removeFromSuperview];
   else effect.alphaValue=opacity;
   w.opaque=!glass;
   if(glass)w.backgroundColor=NSColor.clearColor;
   ok=true; break;
  }
 }
 napi_get_boolean(env,ok,&result);return result;
}
static napi_value front(napi_env env,napi_callback_info info){
 napi_value out;
 NSString *app=NSWorkspace.sharedWorkspace.frontmostApplication.bundleIdentifier;
 napi_create_string_utf8(env,app.UTF8String?:"",NAPI_AUTO_LENGTH,&out);return out;
}
static napi_value selection(napi_env env,napi_callback_info info){
 napi_value out; NSString *text=@"";
 if(AXIsProcessTrusted()){
  AXUIElementRef sys=AXUIElementCreateSystemWide();CFTypeRef element=NULL,value=NULL;
  AXUIElementSetMessagingTimeout(sys,0.3);
  if(AXUIElementCopyAttributeValue(sys,kAXFocusedUIElementAttribute,&element)==kAXErrorSuccess){
   if(AXUIElementCopyAttributeValue((AXUIElementRef)element,kAXSelectedTextAttribute,&value)==kAXErrorSuccess){
    if(CFGetTypeID(value)==CFStringGetTypeID())text=[(__bridge NSString*)value copy];
    CFRelease(value);
   }
   CFRelease(element);
  }
  CFRelease(sys);
 }
 napi_create_string_utf8(env,text.UTF8String,NAPI_AUTO_LENGTH,&out);return out;
}
static napi_value held(napi_env env,napi_callback_info info){
 napi_value out;napi_get_boolean(env,(NSEvent.modifierFlags & (NSEventModifierFlagCommand|NSEventModifierFlagControl|NSEventModifierFlagOption|NSEventModifierFlagShift))!=0,&out);return out;
}
static napi_value init(napi_env env,napi_value exports){
 napi_property_descriptor props[]={{"surface",NULL,surface,NULL,NULL,NULL,napi_default_jsproperty,NULL},{"front",NULL,front,NULL,NULL,NULL,napi_default_jsproperty,NULL},{"selection",NULL,selection,NULL,NULL,NULL,napi_default_jsproperty,NULL},{"held",NULL,held,NULL,NULL,NULL,napi_default_jsproperty,NULL}};
 napi_define_properties(env,exports,4,props);return exports;
}
NAPI_MODULE(foli,init)

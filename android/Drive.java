package app.teledrive.local;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;

public final class Drive extends Activity {
 private WebView web;
 private ValueCallback<Uri[]> chooser;
 private static final String ORIGIN="https://appassets.androidplatform.net/";
 private File temp;
 private void toast(final String msg){runOnUiThread(()->Toast.makeText(this,msg,Toast.LENGTH_LONG).show());}

 public class Save {
  FileOutputStream out;
  String name;
  @JavascriptInterface public void begin(String filename)throws IOException{
   if(out!=null){try{out.close();}catch(IOException ignored){}out=null;}
   name=(filename==null||filename.trim().isEmpty()?"download":filename).replaceAll("[^\\p{L}\\p{M}0-9_. -]","_");
   out=new FileOutputStream(temp);
  }
  @JavascriptInterface public void write(String data)throws IOException{
   if(out==null)throw new IOException("Export stream not started");
   out.write(android.util.Base64.decode(data,android.util.Base64.DEFAULT));
  }
  @JavascriptInterface public void finish()throws IOException{
   if(out==null)return;
   out.flush();out.close();out=null;
   final String saveName=name;
   runOnUiThread(()->startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE,saveName),22));
  }
  @JavascriptInterface public void abort(){
   if(out!=null){try{out.close();}catch(IOException ignored){}out=null;}
   if(temp!=null&&temp.exists())temp.delete();
  }
 }

 @Override public void onCreate(Bundle b){super.onCreate(b);
  getWindow().setStatusBarColor(0xff1d75e9);
  temp=new File(getCacheDir(),"export.tmp");
  web=new WebView(this);setContentView(web);
  WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);
  web.addJavascriptInterface(new Save(),"Android");
  web.setWebViewClient(new WebViewClient(){
   @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest r){
    String url=r.getUrl().toString();if(!url.startsWith(ORIGIN))return null;
    String path=url.substring(ORIGIN.length());if(path.isEmpty())path="index.html";
    String mime=path.endsWith(".html")?"text/html":path.endsWith(".js")?"application/javascript":path.endsWith(".css")?"text/css":path.endsWith(".wasm")?"application/wasm":path.endsWith(".jpg")?"image/jpeg":path.endsWith(".png")?"image/png":path.endsWith(".svg")?"image/svg+xml":path.endsWith(".woff2")?"font/woff2":"application/octet-stream";
    try{if(!path.matches("[a-z0-9._-]+"))throw new IOException();return new WebResourceResponse(mime,null,getAssets().open(path));}catch(IOException e){return new WebResourceResponse("text/plain","utf-8",null);}
   }
   @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){if("my.telegram.org".equals(r.getUrl().getHost())&&"https".equals(r.getUrl().getScheme()))startActivity(new Intent(Intent.ACTION_VIEW,r.getUrl()));return true;}
  });
  web.setWebChromeClient(new WebChromeClient(){
   @Override public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> callback,FileChooserParams params){
    if(chooser!=null)chooser.onReceiveValue(null);chooser=callback;
    startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true),21);return true;
   }
  });web.loadUrl(ORIGIN);
 }

 @Override protected void onActivityResult(int request,int result,Intent data){super.onActivityResult(request,result,data);
  if(request==21&&chooser!=null){Uri[] list=null;if(result==RESULT_OK&&data!=null){if(data.getClipData()!=null){list=new Uri[data.getClipData().getItemCount()];for(int i=0;i<list.length;i++)list[i]=data.getClipData().getItemAt(i).getUri();}else if(data.getData()!=null)list=new Uri[]{data.getData()};}chooser.onReceiveValue(list);chooser=null;}
  if(request==22){if(result==RESULT_OK&&data!=null&&data.getData()!=null){Uri uri=data.getData();File ready=new File(getCacheDir(),"export"+System.nanoTime());if(!temp.renameTo(ready)){toast("Could not open file");return;}
    new Thread(()->{try(InputStream in=new FileInputStream(ready);OutputStream out=getContentResolver().openOutputStream(uri)){if(out==null)throw new IOException("No stream");byte[] buf=new byte[65536];int n;while((n=in.read(buf))!=-1)out.write(buf,0,n);toast("File saved");}catch(Exception e){toast("Could not save file");}finally{ready.delete();}}).start();}else temp.delete();}
 }

 @Override public void onBackPressed(){
  web.evaluateJavascript("(function(){const d=document.querySelector('.dialog');if(d&&d.dataset.auth==='true')return 'auth';const b=document.querySelector('.dialog .dismiss,.veil,[aria-label=Back]');if(b){b.click();return 'true'}return 'false'})()",v->{
   if("\"auth\"".equals(v)){toast("Tap Close to cancel sign-in");}
   else if(!"\"true\"".equals(v)&&!"true".equals(v)){moveTaskToBack(true);}
  });
 }
}

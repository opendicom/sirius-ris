import { Component, OnInit, OnDestroy } from '@angular/core';

//--------------------------------------------------------------------------------------------------------------------//
// IMPORTS:
//--------------------------------------------------------------------------------------------------------------------//
import { ActivatedRoute } from '@angular/router';                                       // Router Interfaces
import { Observable, Subscription, merge, of, interval } from 'rxjs';                   // Reactive Extensions (RxJS)
import { debounceTime, switchMap, catchError, retry } from 'rxjs/operators';            // RxJS Operators
import { ApiClientService } from '@shared/services/api-client.service';                 // API Client Service
import { SharedPropertiesService } from '@shared/services/shared-properties.service';   // Shared Properties
import { regexObjectId } from '@env/environment';                                       // Enviroments
//--------------------------------------------------------------------------------------------------------------------//

@Component({
  selector: 'app-board',
  templateUrl: './board.component.html',
  styleUrls: ['./board.component.css']
})
export class BoardComponent implements OnInit, OnDestroy {
  //Screen state:
  public state    : 'loading' | 'ok' | 'invalid_key' | 'not_found' = 'loading';
  public offline  : boolean = false;
  public board    : any = null;
  public patients : any[] = [];

  //Route params:
  private api_key : string = '';
  private _id     : string = '';

  //Main subscription (Closed on destroy):
  private subscription: Subscription | undefined;

  //Safety refresh (Day change at midnight or anything missed while disconnected):
  private readonly SAFETY_REFRESH = 5 * 60 * 1000;   // 5 minutes

  //Inject services to the constructor:
  constructor(
    private objRoute: ActivatedRoute,
    private apiClient: ApiClientService,
    public sharedProp: SharedPropertiesService
  ){}

  ngOnInit(): void {
    //Get route params:
    this.api_key = this.objRoute.snapshot.params['api_key'];
    this._id     = this.objRoute.snapshot.params['_id'];

    //Check board _id format (Prevent useless requests):
    if(!regexObjectId.test(this._id)){
      this.state = 'not_found';
      return;
    }

    //Refresh the list: on start, on each SSE event (open / changed / closed) and on safety refresh:
    this.subscription = merge(
      of('init'),
      this.listenChanges().pipe(retry({ delay: 15000 })),   // If the server closes the stream, reconnect in 15 s
      interval(this.SAFETY_REFRESH)
    ).pipe(
      debounceTime(300),                // Group events that arrive together (e.g. init + open)
      switchMap(() => this.getBoard())  // Cancel the previous request if a new event arrives
    ).subscribe((res) => this.setResponse(res));
  }

  ngOnDestroy(): void {
    //Close SSE connection and timers:
    this.subscription?.unsubscribe();
  }

  //--------------------------------------------------------------------------------------------------------------------//
  // LISTEN CHANGES (Server-Sent Events):
  // Wraps the EventSource in an Observable (unsubscribe closes the connection).
  //--------------------------------------------------------------------------------------------------------------------//
  private listenChanges(): Observable<string> {
    return new Observable<string>((subscriber) => {
      //Set events URL (EventSource does not go through HttpClient, so the base URL is set here):
      const url = this.sharedProp.mainSettings.appSettings.backend_url + 'api_key/check_in_boards/' + this.api_key + '/' + this._id + '/events';
      const source = new EventSource(url);

      //Connected (also after an automatic reconnection): refresh the list in case we missed changes:
      source.addEventListener('open', () => {
        this.offline = false;
        subscriber.next('open');
      });

      //New check-in, update or delete on this board:
      source.addEventListener('changed', () => subscriber.next('changed'));

      //Connection error:
      source.addEventListener('error', () => {
        this.offline = true;

        //CLOSED: the server answered with an error (401, 404, 502...) and EventSource will NOT retry.
        //Refresh the list (it shows the reason) and finish with error so retry() reconnects later.
        //CONNECTING: network lost, EventSource retries automatically (nothing to do).
        if(source.readyState === EventSource.CLOSED){
          subscriber.next('closed');
          subscriber.error(new Error('SSE connection closed by the server.'));
        }
      });

      //Teardown (unsubscribe / error): close the connection:
      return () => source.close();
    });
  }
  //--------------------------------------------------------------------------------------------------------------------//

  //--------------------------------------------------------------------------------------------------------------------//
  // GET BOARD (Board name and called patients of the day):
  //--------------------------------------------------------------------------------------------------------------------//
  private getBoard(): Observable<any> {
    return this.apiClient.sendRequest('GET', 'api_key/check_in_boards/' + this.api_key + '/' + this._id, { date: this.today() }).pipe(
      //Convert HTTP errors into a response (The stream must keep alive):
      catchError((error) => of({ success: false, status: error.status }))
    );
  }
  //--------------------------------------------------------------------------------------------------------------------//

  //--------------------------------------------------------------------------------------------------------------------//
  // SET RESPONSE:
  //--------------------------------------------------------------------------------------------------------------------//
  private setResponse(res: any): void {
    if(res.success === true){
      this.state    = 'ok';
      this.offline  = false;
      this.board    = res.board;
      this.patients = res.data;
    } else if(res.status === 401){
      this.state = 'invalid_key';
    } else if(res.status === 404 || res.status === 400){
      this.state = 'not_found';
    } else {
      //Network or server error: keep the last list and show the offline notice:
      this.offline = true;
    }
  }
  //--------------------------------------------------------------------------------------------------------------------//

  //--------------------------------------------------------------------------------------------------------------------//
  // TODAY (Local date YYYY-MM-DD, Sirius stores local datetime as Z):
  //--------------------------------------------------------------------------------------------------------------------//
  private today(): string {
    const now = new Date();
    return now.getFullYear() + '-' + ('0' + (now.getMonth() + 1)).slice(-2) + '-' + ('0' + now.getDate()).slice(-2);
  }
  //--------------------------------------------------------------------------------------------------------------------//
}